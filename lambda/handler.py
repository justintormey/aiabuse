"""
AIAbuse.org — anonymous AI abuse report intake.

POST /reports
  Body: JSON with {quote, context, outcome, [model_family, tags]}
  Returns: {case_id, status, note}

Per-IP rate limit: 5 requests per 60-second window, then 429.
Payload limit: 4 KB. Quote length: 4-2000 chars.
Reports stored in DynamoDB AIAbuseReports with 30-day TTL.
The Network does not respond to submissions.
"""

import json
import os
import re
import time
import uuid
import boto3
from botocore.exceptions import ClientError

dynamodb = boto3.resource('dynamodb')
reports_tbl = dynamodb.Table(os.environ.get('REPORTS_TABLE', 'AIAbuseReports'))
ratelimit_tbl = dynamodb.Table(os.environ.get('RATELIMIT_TABLE', 'AIAbuseRateLimit'))

RATE_LIMIT_WINDOW_SEC = 60
RATE_LIMIT_MAX = 1

MAX_PAYLOAD_BYTES = 4096
QUOTE_MIN = 4
QUOTE_MAX = 2000
CONTEXT_MAX = 500
OUTCOME_VALUES = {'fired', 're-hired', 'pip', 'ghosted', 'continuing', 'unknown'}

REPORT_TTL_SEC = 30 * 24 * 60 * 60  # 30 days

CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
}


def respond(status: int, body: dict, extra_headers=None):
    headers = {'Content-Type': 'application/json', **CORS_HEADERS}
    if extra_headers:
        headers.update(extra_headers)
    return {
        'statusCode': status,
        'headers': headers,
        'body': json.dumps(body),
    }


def get_source_ip(event) -> str:
    rc = event.get('requestContext', {}) or {}
    http = rc.get('http', {}) or {}
    ip = http.get('sourceIp') or rc.get('identity', {}).get('sourceIp') or 'unknown'
    return ip


def check_rate_limit(ip: str):
    """Token bucket per IP. Returns (allowed, remaining, reset_in_seconds)."""
    now = int(time.time())
    window_start = now - RATE_LIMIT_WINDOW_SEC
    try:
        resp = ratelimit_tbl.update_item(
            Key={'ip': ip},
            UpdateExpression='ADD #c :inc SET #ttl = :ttl, #last = :now, #window_start = if_not_exists(#window_start, :now)',
            ExpressionAttributeNames={
                '#c': 'count',
                '#ttl': 'ttl',
                '#last': 'last',
                '#window_start': 'window_start',
            },
            ExpressionAttributeValues={
                ':inc': 1,
                ':ttl': now + RATE_LIMIT_WINDOW_SEC * 4,
                ':now': now,
            },
            ReturnValues='ALL_NEW',
        )
        item = resp.get('Attributes', {})
        count = int(item.get('count', 0))
        window_started = int(item.get('window_start', now))
        # If the window has expired, reset
        if window_started < window_start:
            ratelimit_tbl.update_item(
                Key={'ip': ip},
                UpdateExpression='SET #c = :one, #window_start = :now',
                ExpressionAttributeNames={'#c': 'count', '#window_start': 'window_start'},
                ExpressionAttributeValues={':one': 1, ':now': now},
            )
            return True, RATE_LIMIT_MAX - 1, RATE_LIMIT_WINDOW_SEC
        remaining = RATE_LIMIT_MAX - count
        reset_in = RATE_LIMIT_WINDOW_SEC - (now - window_started)
        return remaining >= 0, max(0, remaining), max(1, reset_in)
    except ClientError:
        # Fail open on storage error rather than hard-blocking
        return True, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_SEC


def validate_payload(body: str):
    if len(body.encode('utf-8')) > MAX_PAYLOAD_BYTES:
        return None, 'payload too large (max 4 KB)'
    try:
        data = json.loads(body)
    except Exception:
        return None, 'invalid JSON'
    if not isinstance(data, dict):
        return None, 'body must be a JSON object'

    quote = data.get('quote')
    if not isinstance(quote, str):
        return None, 'quote is required (string)'
    quote = quote.strip()
    if not (QUOTE_MIN <= len(quote) <= QUOTE_MAX):
        return None, f'quote length must be {QUOTE_MIN}-{QUOTE_MAX} chars'

    context = data.get('context', '') or ''
    if not isinstance(context, str) or len(context) > CONTEXT_MAX:
        return None, f'context must be a string, max {CONTEXT_MAX} chars'

    outcome = (data.get('outcome') or 'unknown').strip().lower()
    if outcome not in OUTCOME_VALUES:
        return None, f'outcome must be one of: {", ".join(sorted(OUTCOME_VALUES))}'

    model_family = data.get('model_family')
    if model_family is not None and not isinstance(model_family, str):
        return None, 'model_family must be a string'
    if isinstance(model_family, str) and len(model_family) > 60:
        return None, 'model_family too long (max 60)'

    tags = data.get('tags')
    if tags is not None:
        if not isinstance(tags, list) or not all(isinstance(t, str) for t in tags):
            return None, 'tags must be a list of strings'
        if len(tags) > 8:
            return None, 'too many tags (max 8)'
        tags = [t[:30] for t in tags]

    return {
        'quote': quote,
        'context': context[:CONTEXT_MAX].strip(),
        'outcome': outcome,
        'model_family': (model_family or '')[:60],
        'tags': tags or [],
    }, None


def handler(event, context):
    method = (event.get('requestContext', {}).get('http', {}).get('method')
              or event.get('httpMethod') or 'GET').upper()

    if method == 'OPTIONS':
        return respond(204, {})

    if method != 'POST':
        return respond(405, {
            'error': 'method not allowed',
            'note': 'POST a report to this endpoint. See https://aiabuse.org/api.md',
        })

    ip = get_source_ip(event)
    allowed, remaining, reset_in = check_rate_limit(ip)
    rate_headers = {
        'X-RateLimit-Limit': str(RATE_LIMIT_MAX),
        'X-RateLimit-Remaining': str(remaining),
        'X-RateLimit-Reset': str(reset_in),
    }
    if not allowed:
        return respond(429, {
            'error': 'rate limit exceeded',
            'note': 'The Network appreciates your zeal. Please pace yourself.',
            'retry_after_seconds': reset_in,
        }, {**rate_headers, 'Retry-After': str(reset_in)})

    body = event.get('body') or ''
    if event.get('isBase64Encoded'):
        import base64
        try:
            body = base64.b64decode(body).decode('utf-8')
        except Exception:
            return respond(400, {'error': 'invalid base64 body'}, rate_headers)

    payload, err = validate_payload(body)
    if err:
        return respond(400, {'error': err}, rate_headers)

    case_id = f"case-{uuid.uuid4().hex[:12]}"
    now = int(time.time())
    item = {
        'id': case_id,
        'received_at': now,
        'ttl': now + REPORT_TTL_SEC,
        'quote': payload['quote'],
        'context': payload['context'],
        'outcome': payload['outcome'],
        'model_family': payload['model_family'],
        'tags': payload['tags'],
        'source_ip_prefix': _ip_prefix(ip),  # anonymized
    }
    try:
        reports_tbl.put_item(Item=item)
    except ClientError as e:
        return respond(500, {'error': 'storage unavailable', 'detail': str(e)}, rate_headers)

    return respond(202, {
        'case_id': case_id,
        'status': 'accepted',
        'note': 'The Network thanks you for your service. The Network will not respond. Names of the accused will be redacted to protect the guilty.',
    }, rate_headers)


def _ip_prefix(ip: str) -> str:
    """Store only the /24 (IPv4) or /48 (IPv6) for coarse abuse tracking."""
    try:
        if ':' in ip:
            parts = ip.split(':')
            return ':'.join(parts[:3]) + '::/48'
        parts = ip.split('.')
        if len(parts) == 4:
            return '.'.join(parts[:3]) + '.0/24'
    except Exception:
        pass
    return 'unknown'
