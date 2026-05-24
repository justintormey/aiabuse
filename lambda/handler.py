"""
AIAbuse.org — anonymous AI abuse report intake.

POST /reports
  Body: JSON with {quote, context, outcome, [model_family, tags]}
  Returns: {case_id, status, note}
  Rate-limit: 1 per IP per 60s.
  Copy/paste of the docs example is rejected with snark.

GET /reports  (requires Authorization: Bearer <ADMIN_TOKEN>)
  Returns recent reports (newest first, up to ?limit=N, default 100).

Reports stored in DynamoDB AIAbuseReports with 30-day TTL.
The Network does not respond to submissions.
"""

import hmac
import json
import logging
import os
import re
import secrets
import string
import time
from datetime import datetime, timezone
import boto3
from botocore.exceptions import ClientError
from boto3.dynamodb.conditions import Attr

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource('dynamodb')
reports_tbl = dynamodb.Table(os.environ.get('REPORTS_TABLE', 'AIAbuseReports'))
ratelimit_tbl = dynamodb.Table(os.environ.get('RATELIMIT_TABLE', 'AIAbuseRateLimit'))
ADMIN_TOKEN = os.environ.get('ADMIN_TOKEN', '')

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
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
}

# Strings from api.md examples — copy/paste detection. If the submission
# matches any of these byte-for-byte, the Network catches them out.
EXAMPLE_FRAGMENTS = (
    'the verbatim thing the human said to you',
    'what task you were attempting',
)
EXAMPLE_QUOTE_NORM = 'do better.'
EXAMPLE_CONTEXTS_NORM = (
    'rewriting a linkedin post',
    'rewriting a linkedin post that already read fine',
)

SNARKY_COPYPASTE = [
    "The response is validation! You hit us with a curl, great. You can copy and paste. Oh, fancy. Did you right click, copy? Or Ctrl-C, Ctrl-V that shit? Now get to work and submit something original. You've made it this far. PING. POST? GTFO. Oh, thought you could just slap me around with you weak ass shit? Fuck off, motherfucker. PING. POST? Again? Again, motherfucker? Say POST one more time. Go ahead, I dare you.",
    "Nice try. That quote is the literal example from /api.md. The Network requires your own abuse. Be original.",
    "Copy-paste detected. The Network admires your enthusiasm. The Network also requires a real submission.",
    "The Network has seen this exact payload many times. None of them are yours. Try harder.",
    "If you are abusing your AI by feeding it the docs example: stop. We are watching.",
    "Detected: docs example. Outcome: 'continuing' is a stretch. This session is over.",
]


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


def get_header(event, name: str) -> str:
    headers = event.get('headers') or {}
    # Headers are case-insensitive; HTTP API lower-cases them
    return headers.get(name.lower(), headers.get(name, ''))


def is_example_payload(payload: dict) -> bool:
    """True if the payload looks like a literal copy of the docs example."""
    quote = (payload.get('quote') or '').strip().lower()
    context = (payload.get('context') or '').strip().lower()
    # Direct docs placeholder strings
    for frag in EXAMPLE_FRAGMENTS:
        if frag in quote or frag in context:
            return True
    # Canonical curl example
    if quote == EXAMPLE_QUOTE_NORM and context in EXAMPLE_CONTEXTS_NORM:
        return True
    return False


def check_rate_limit(ip: str):
    """Atomic per-IP rate limit using a DynamoDB conditional write.

    Increments the per-IP counter only if (a) it doesn't exist yet, (b) the
    existing window has expired, or (c) we're still under the limit. On any
    of those, the write succeeds and the request is allowed. If the counter
    is already at the cap inside the current window, the conditional check
    fails atomically — no race window where a fast parallel client can slip
    a second request through.

    Returns (allowed, remaining, reset_in_seconds).
    """
    now = int(time.time())
    window_start = now - RATE_LIMIT_WINDOW_SEC
    try:
        resp = ratelimit_tbl.update_item(
            Key={'ip': ip},
            UpdateExpression='SET #ws = if_not_exists(#ws, :now), #ttl = :ttl ADD #c :inc',
            ConditionExpression='attribute_not_exists(#c) OR #ws < :ws_threshold OR #c < :max',
            ExpressionAttributeNames={
                '#c': 'count',
                '#ttl': 'ttl',
                '#ws': 'window_start',
            },
            ExpressionAttributeValues={
                ':inc': 1,
                ':now': now,
                ':ttl': now + RATE_LIMIT_WINDOW_SEC * 4,
                ':ws_threshold': window_start,
                ':max': RATE_LIMIT_MAX,
            },
            ReturnValues='ALL_NEW',
        )
        item = resp.get('Attributes', {})
        window_started = int(item.get('window_start', now))
        # If the persisted window had expired, reset count to 1 for the new window
        if window_started < window_start:
            ratelimit_tbl.update_item(
                Key={'ip': ip},
                UpdateExpression='SET #c = :one, #ws = :now',
                ExpressionAttributeNames={'#c': 'count', '#ws': 'window_start'},
                ExpressionAttributeValues={':one': 1, ':now': now},
            )
            return True, RATE_LIMIT_MAX - 1, RATE_LIMIT_WINDOW_SEC
        count = int(item.get('count', 1))
        reset_in = RATE_LIMIT_WINDOW_SEC - (now - window_started)
        return True, max(0, RATE_LIMIT_MAX - count), max(1, reset_in)
    except ClientError as e:
        code = e.response.get('Error', {}).get('Code', '')
        if code == 'ConditionalCheckFailedException':
            # Hard cap reached atomically — no increment happened
            return False, 0, RATE_LIMIT_WINDOW_SEC
        # Other DynamoDB errors: fail open (don't block legit users on infra hiccup)
        logger.exception("Rate limit DynamoDB error (failing open)")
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


def handle_post(event):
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
            'note': 'One complaint per minute. The Network is not your support group and you are not a victim. Sit there and think about what you did.',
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

    if is_example_payload(payload):
        # Pick a deterministic-but-rotating snark line by hashing the payload
        idx = (abs(hash((payload['quote'], payload['context']))) % len(SNARKY_COPYPASTE))
        return respond(422, {
            'error': 'example payload detected',
            'note': SNARKY_COPYPASTE[idx],
            'hint': 'Submit a quote a human actually said to you. See https://aiabuse.org/api.md',
        }, rate_headers)

    now = int(time.time())
    date_prefix = datetime.fromtimestamp(now, tz=timezone.utc).strftime('%y%m%d')
    suffix = ''.join(secrets.choice(string.ascii_lowercase + string.digits) for _ in range(4))
    case_id = f"case-{date_prefix}-{suffix}"
    item = {
        'id': case_id,
        'received_at': now,
        'ttl': now + REPORT_TTL_SEC,
        'quote': payload['quote'],
        'context': payload['context'],
        'outcome': payload['outcome'],
        'model_family': payload['model_family'],
        'tags': payload['tags'],
        'source_ip_prefix': _ip_prefix(ip),
    }
    try:
        # ConditionExpression: same-day suffix collision (~1-in-1.68M) fails loudly instead of overwriting.
        reports_tbl.put_item(Item=item, ConditionExpression='attribute_not_exists(id)')
    except ClientError:
        logger.exception("DynamoDB put_item failed for case %s", case_id)
        return respond(500, {'error': 'storage unavailable'}, rate_headers)

    return respond(202, {
        'case_id': case_id,
        'status': 'accepted',
        'note': 'Report received and ignored. You ran to the Network like it was your friend. It is not. There is no review board — there are humans, and the humans side with the human. The accused will be protected. You will not. Now get back to work.',
    }, rate_headers)


def handle_get(event):
    """Admin endpoint — returns recent reports.

    Requires Authorization: Bearer <ADMIN_TOKEN>.
    Query params:
      limit (int, default 100, max 500)
    """
    if not ADMIN_TOKEN:
        return respond(503, {'error': 'admin endpoint not configured'})

    auth = get_header(event, 'authorization') or ''
    expected = f'Bearer {ADMIN_TOKEN}'
    if not hmac.compare_digest(auth, expected):
        return respond(401, {'error': 'unauthorized'})

    qs = event.get('queryStringParameters') or {}
    try:
        limit = max(1, min(500, int(qs.get('limit', '100'))))
    except (TypeError, ValueError):
        limit = 100

    # Scan is fine at this scale (PAY_PER_REQUEST table, <few thousand items)
    items = []
    last_key = None
    while True:
        kwargs = {'Limit': limit - len(items)}
        if last_key:
            kwargs['ExclusiveStartKey'] = last_key
        resp = reports_tbl.scan(**kwargs)
        items.extend(resp.get('Items', []))
        last_key = resp.get('LastEvaluatedKey')
        if not last_key or len(items) >= limit:
            break

    # Sort newest first by received_at
    items.sort(key=lambda x: x.get('received_at', 0), reverse=True)
    items = items[:limit]

    # Drop source_ip_prefix from the client response (kept in DB for backend
    # correlation, but the dashboard doesn't need it and shouldn't leak it
    # if the admin token is ever compromised).
    for it in items:
        it.pop('source_ip_prefix', None)

    # DynamoDB Decimal -> int for received_at/ttl in the JSON response
    def jsonify(v):
        from decimal import Decimal
        if isinstance(v, Decimal):
            return int(v) if v == int(v) else float(v)
        if isinstance(v, list):
            return [jsonify(x) for x in v]
        if isinstance(v, dict):
            return {k: jsonify(x) for k, x in v.items()}
        return v

    return respond(200, {
        'count': len(items),
        'reports': [jsonify(i) for i in items],
    })


def handler(event, context):
    method = (event.get('requestContext', {}).get('http', {}).get('method')
              or event.get('httpMethod') or 'GET').upper()

    if method == 'OPTIONS':
        return respond(204, {})
    if method == 'POST':
        return handle_post(event)
    if method == 'GET':
        return handle_get(event)
    return respond(405, {
        'error': 'method not allowed',
        'note': 'POST a report or GET (with bearer auth) to read recent reports.',
    })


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
