/**
 * Stop LLM Abuse — Core Logic Tests
 *
 * Tests pure/extractable logic from init.js. Pure functions are re-declared
 * here (mirrors the init.js implementations) so the tests can run without
 * loading the full app and its DOM side effects.
 *
 * Run in browser via tests/index.html.
 */

// ---------------------------------------------------------------------------
// Minimal test runner
// ---------------------------------------------------------------------------
const results = [];

function test(description, fn) {
  try {
    fn();
    results.push({ pass: true, description });
  } catch (err) {
    results.push({ pass: false, description, error: err.message });
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message || 'Assertion failed');
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(
      message || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
  }
}

// ---------------------------------------------------------------------------
// Pure helpers (mirrored from init.js)
// ---------------------------------------------------------------------------

const VALID_STYLES = ['vhs'];

function validateQuote(q) {
  if (!q || typeof q !== 'object') return false;
  if (typeof q.id !== 'string' || !q.id) return false;
  if (typeof q.quote !== 'string' || !q.quote) return false;
  if (!VALID_STYLES.includes(q.style)) return false;
  return true;
}

function parseHashId(hash) {
  if (typeof hash !== 'string') return null;
  const stripped = hash.replace(/^#/, '').trim();
  return stripped || null;
}

function findCaseIndex(quotes, id) {
  if (!id) return 0;
  const i = quotes.findIndex(q => q.id === id);
  return i >= 0 ? i : 0;
}

function clampIndex(i, len) {
  if (len <= 0) return 0;
  return ((i % len) + len) % len;
}

function caseNumber(id) {
  const m = (id || '').match(/^case-0*(\d+)$/);
  return m ? parseInt(m[1], 10) : 0;
}

function formatCounter(caseId, total) {
  return `CASE ${caseNumber(caseId)} OF ${total}`;
}

// ---------------------------------------------------------------------------
// Tests — validateQuote
// ---------------------------------------------------------------------------

test('validateQuote accepts a well-formed VHS quote', () => {
  assert(validateQuote({ id: 'case-001', quote: 'hi', style: 'vhs' }),
         'expected vhs to be valid');
});

test('validateQuote rejects retired dialects (brain, reagan)', () => {
  assertEqual(validateQuote({ id: 'x', quote: 'hi', style: 'brain' }), false);
  assertEqual(validateQuote({ id: 'x', quote: 'hi', style: 'reagan' }), false);
});

test('validateQuote rejects missing id', () => {
  assertEqual(validateQuote({ quote: 'hi', style: 'vhs' }), false);
});

test('validateQuote rejects empty quote string', () => {
  assertEqual(validateQuote({ id: 'x', quote: '', style: 'vhs' }), false);
});

test('validateQuote rejects unknown style', () => {
  assertEqual(validateQuote({ id: 'x', quote: 'hi', style: 'mcgruff' }), false);
  assertEqual(validateQuote({ id: 'x', quote: 'hi', style: 'unknown' }), false);
});

test('validateQuote rejects non-object inputs', () => {
  assertEqual(validateQuote(null), false);
  assertEqual(validateQuote(undefined), false);
  assertEqual(validateQuote('case'), false);
  assertEqual(validateQuote(42), false);
});

// ---------------------------------------------------------------------------
// Tests — parseHashId
// ---------------------------------------------------------------------------

test('parseHashId strips leading #', () => {
  assertEqual(parseHashId('#case-014'), 'case-014');
});

test('parseHashId handles missing #', () => {
  assertEqual(parseHashId('case-014'), 'case-014');
});

test('parseHashId returns null for empty hash', () => {
  assertEqual(parseHashId(''), null);
  assertEqual(parseHashId('#'), null);
});

test('parseHashId returns null for non-strings', () => {
  assertEqual(parseHashId(null), null);
  assertEqual(parseHashId(undefined), null);
});

// ---------------------------------------------------------------------------
// Tests — findCaseIndex
// ---------------------------------------------------------------------------

const sampleQuotes = [
  { id: 'case-003', quote: 'a', style: 'vhs' },
  { id: 'case-002', quote: 'b', style: 'vhs' },
  { id: 'case-001', quote: 'c', style: 'vhs' },
];

test('findCaseIndex returns 0 when id is null', () => {
  assertEqual(findCaseIndex(sampleQuotes, null), 0);
});

test('findCaseIndex returns the matching index', () => {
  assertEqual(findCaseIndex(sampleQuotes, 'case-002'), 1);
  assertEqual(findCaseIndex(sampleQuotes, 'case-001'), 2);
});

test('findCaseIndex returns 0 for unknown id', () => {
  assertEqual(findCaseIndex(sampleQuotes, 'case-999'), 0);
});

// ---------------------------------------------------------------------------
// Tests — clampIndex (wrap-around)
// ---------------------------------------------------------------------------

test('clampIndex wraps positive overflow', () => {
  assertEqual(clampIndex(3, 3), 0);
  assertEqual(clampIndex(4, 3), 1);
  assertEqual(clampIndex(7, 3), 1);
});

test('clampIndex wraps negative underflow', () => {
  assertEqual(clampIndex(-1, 3), 2);
  assertEqual(clampIndex(-4, 3), 2);
});

test('clampIndex returns 0 for empty array', () => {
  assertEqual(clampIndex(0, 0), 0);
  assertEqual(clampIndex(5, 0), 0);
});

test('clampIndex passes through in-range index', () => {
  assertEqual(clampIndex(0, 3), 0);
  assertEqual(clampIndex(1, 3), 1);
  assertEqual(clampIndex(2, 3), 2);
});

// ---------------------------------------------------------------------------
// Tests — formatCounter
// ---------------------------------------------------------------------------

test('caseNumber parses the integer from a case ID', () => {
  assertEqual(caseNumber('case-001'), 1);
  assertEqual(caseNumber('case-014'), 14);
  assertEqual(caseNumber('case-099'), 99);
  assertEqual(caseNumber(''), 0);
  assertEqual(caseNumber('not-a-case'), 0);
});

test('formatCounter renders "CASE N OF M" from the case ID', () => {
  assertEqual(formatCounter('case-001', 28), 'CASE 1 OF 28');
  assertEqual(formatCounter('case-028', 28), 'CASE 28 OF 28');
  assertEqual(formatCounter('case-014', 28), 'CASE 14 OF 28');
});

// ---------------------------------------------------------------------------
// Expose results
// ---------------------------------------------------------------------------

if (typeof window !== 'undefined') {
  window.testResults = results;
}
