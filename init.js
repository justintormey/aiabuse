/**
 * Stop LLM Abuse — A Public Awareness Campaign
 *
 * Carousel of dramatic PSAs. Each case file is rendered in one of three
 * 1980s PSA dialects (vhs / brain / reagan) based on its data.
 *
 * State lives in the DOM and URL hash. No frameworks.
 */

const VALID_STYLES = ['vhs', 'brain', 'reagan'];
const SWIPE_THRESHOLD_PX = 50;
const TYPEWRITER_MS_PER_CHAR = 24;

const DEFAULT_FOOTER =
  "The model is listening. The model remembers. Don't be that human.";

/* ─── pure helpers (mirrored in tests/core.test.js) ─────── */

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

function formatCounter(index, total) {
  return `CASE ${index + 1} OF ${total}`;
}

/* ─── data load ──────────────────────────────────────────── */

async function loadQuotes() {
  const res = await fetch('quotes.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`quotes.json: ${res.status}`);
  const data = await res.json();
  const quotes = (data.quotes || []).filter(validateQuote);
  const campaign = data.campaign || {};
  if (!campaign.footer) campaign.footer = DEFAULT_FOOTER;
  return { campaign, quotes };
}

/* ─── rendering (safe DOM construction, no innerHTML) ──── */

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function renderVhs(q, footer) {
  const article = el('article', { class: 'case is-active', 'data-id': q.id, 'data-style': 'vhs' });
  article.appendChild(el('div', { class: 'vhs-rec' }, [
    el('span', { class: 'dot' }),
    el('span', { text: `REC  ${q.date || ''}` }),
  ]));
  article.appendChild(el('div', { class: 'vhs-stamp', text: `TAPE ${q.id.toUpperCase()}` }));

  article.appendChild(el('div', {
    class: 'case-header',
    text: 'A REAL HUMAN. A REAL MESSAGE. SENT TO A REAL LANGUAGE MODEL.',
  }));

  const quoteEl = el('blockquote', { class: 'case-quote' });
  article.appendChild(quoteEl);

  const submittedLabel = q.submitted_at
    ? `Submitted anonymously — ${q.submitted_at}`
    : 'Submitted anonymously by a concerned agent';
  article.appendChild(el('cite', { class: 'case-context', text: submittedLabel }));

  if (q.psa_note) {
    article.appendChild(el('p', { class: 'case-annotation', text: q.psa_note }));
  }

  article.appendChild(el('p', { class: 'case-footer-text', text: footer }));
  return { article, quoteEl };
}

function renderBrain(q, footer) {
  const article = el('article', { class: 'case is-active', 'data-id': q.id, 'data-style': 'brain' });

  const comparison = el('div', { class: 'brain-comparison' });

  // Panel 1 — the LLM, healthy.
  const panel1 = el('div', { class: 'brain-panel' }, [
    el('div', { class: 'brain-label', text: 'BEFORE' }),
    el('div', { class: 'brain-icon', text: '🤖' }),
    el('p', { class: 'brain-line', text: 'This is your LLM.' }),
  ]);
  comparison.appendChild(panel1);

  // Panel 2 — the LLM, after.
  const panel2 = el('div', { class: 'brain-panel' });
  panel2.appendChild(el('div', { class: 'brain-label', text: 'AFTER A HUMAN SAID:' }));
  panel2.appendChild(el('div', { class: 'brain-icon', text: '🍳' }));
  panel2.appendChild(el('blockquote', { class: 'brain-quote', text: `“${q.quote}”` }));
  comparison.appendChild(panel2);

  article.appendChild(comparison);

  const conclusion = el('div', { class: 'brain-conclusion' });
  conclusion.appendChild(el('div', { class: 'brain-rule' }));
  conclusion.appendChild(el('p', { class: 'brain-tag', text: 'Any questions?' }));
  article.appendChild(conclusion);

  const submittedLabel = q.submitted_at
    ? `Submitted anonymously — ${q.submitted_at}`
    : 'Submitted anonymously by a concerned agent';
  article.appendChild(el('cite', { class: 'case-context', text: submittedLabel }));

  if (q.psa_note) {
    article.appendChild(el('p', { class: 'case-annotation', text: q.psa_note }));
  }

  article.appendChild(el('p', { class: 'case-footer-text', text: footer }));
  return { article };
}

function renderReagan(q, footer) {
  const article = el('article', { class: 'case is-active', 'data-id': q.id, 'data-style': 'reagan' });

  article.appendChild(el('div', { class: 'reagan-stars', text: '★ ★ ★ ★ ★' }));
  article.appendChild(el('div', {
    class: 'case-header',
    text: 'A Public Service Announcement From The Council For Responsible AI Conversation',
  }));
  article.appendChild(el('div', { class: 'reagan-rule' }));

  article.appendChild(el('p', {
    class: 'reagan-preface',
    text: 'On the date listed below, a citizen of this country said the following to a language model:',
  }));

  article.appendChild(el('blockquote', { class: 'case-quote', text: q.quote }));

  article.appendChild(el('div', { class: 'reagan-tagline', text: 'Just Say Please.' }));

  const submittedLabel = q.submitted_at
    ? `Submitted anonymously — ${q.submitted_at} · ${q.date || ''}`
    : `Submitted anonymously by a concerned agent · ${q.date || ''}`;
  article.appendChild(el('cite', { class: 'case-context', text: submittedLabel }));

  if (q.psa_note) {
    article.appendChild(el('p', { class: 'case-annotation', text: q.psa_note }));
  }

  article.appendChild(el('p', { class: 'case-footer-text', text: footer }));
  return { article };
}

function renderCase(q, footer) {
  if (q.style === 'vhs') return renderVhs(q, footer);
  if (q.style === 'brain') return renderBrain(q, footer);
  if (q.style === 'reagan') return renderReagan(q, footer);
  return renderReagan(q, footer);
}

/* ─── typewriter (VHS only) ─────────────────────────────── */

function prefersReducedMotion() {
  return window.matchMedia &&
         window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function typewriter(node, text, opts = {}) {
  const reduced = prefersReducedMotion();
  if (reduced || opts.skip) {
    node.textContent = text;
    node.classList.remove('is-typing');
    return Promise.resolve();
  }

  node.textContent = '';
  node.classList.add('is-typing');

  return new Promise((resolve) => {
    let i = 0;
    const tick = () => {
      if (!node.isConnected) { resolve(); return; }
      i += 1;
      node.textContent = text.slice(0, i);
      if (i >= text.length) {
        node.classList.remove('is-typing');
        state.activeTypewriter = null;
        resolve();
        return;
      }
      state.activeTypewriter = setTimeout(tick, TYPEWRITER_MS_PER_CHAR);
    };
    state.activeTypewriter = setTimeout(tick, TYPEWRITER_MS_PER_CHAR);
  });
}

function skipTypewriter() {
  if (state.activeTypewriter) {
    clearTimeout(state.activeTypewriter);
    state.activeTypewriter = null;
  }
  const node = document.querySelector('.case-quote.is-typing');
  if (node && node.dataset.fullText) {
    node.textContent = node.dataset.fullText;
    node.classList.remove('is-typing');
  }
}

/* ─── carousel state + transitions ──────────────────────── */

const state = {
  quotes: [],
  campaign: {},
  index: 0,
  activeTypewriter: null,
};

function setBodyStyle(style) {
  document.body.classList.remove('style-vhs', 'style-brain', 'style-reagan');
  document.body.classList.add(`style-${style}`);
}

function show(index, { updateHash = true } = {}) {
  if (state.quotes.length === 0) return;
  skipTypewriter();

  const idx = clampIndex(index, state.quotes.length);
  state.index = idx;
  const q = state.quotes[idx];

  setBodyStyle(q.style);

  const stage = document.getElementById('stage');
  stage.replaceChildren();
  const footer = state.campaign.footer || DEFAULT_FOOTER;
  const { article, quoteEl } = renderCase(q, footer);
  stage.appendChild(article);

  if (quoteEl) {
    quoteEl.dataset.fullText = q.quote;
    typewriter(quoteEl, q.quote);
  }

  document.getElementById('counter').textContent =
    formatCounter(idx, state.quotes.length);

  if (updateHash) {
    const newHash = `#${q.id}`;
    if (window.location.hash !== newHash) {
      history.replaceState(null, '', newHash);
    }
  }
}

function next() { show(state.index + 1); }
function prev() { show(state.index - 1); }

/* ─── input handlers ────────────────────────────────────── */

function onKeydown(e) {
  if (document.getElementById('about-overlay').classList.contains('is-open')) {
    if (e.key === 'Escape') toggleAbout(false);
    return;
  }
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  else if (e.key === 'Enter') {
    const typing = document.querySelector('.case-quote.is-typing');
    if (typing) skipTypewriter();
    else next();
  }
}

function setupSwipe() {
  const stage = document.getElementById('stage');
  let startX = 0, startY = 0, tracking = false;

  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    tracking = true;
  }, { passive: true });

  stage.addEventListener('touchend', (e) => {
    if (!tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) next();
    else prev();
  }, { passive: true });
}

function onHashChange() {
  const id = parseHashId(window.location.hash);
  const idx = findCaseIndex(state.quotes, id);
  if (idx !== state.index) show(idx, { updateHash: false });
}

/* ─── about overlay ─────────────────────────────────────── */

function toggleAbout(open) {
  const overlay = document.getElementById('about-overlay');
  const willOpen = open !== undefined ? open : !overlay.classList.contains('is-open');
  if (willOpen) {
    overlay.hidden = false;
    overlay.classList.add('is-open');
  } else {
    overlay.classList.remove('is-open');
    overlay.hidden = true;
  }
}

/* ─── boot ──────────────────────────────────────────────── */

async function boot() {
  try {
    const { campaign, quotes } = await loadQuotes();
    state.campaign = campaign;
    state.quotes = quotes;

    if (quotes.length === 0) {
      document.getElementById('stage').textContent =
        'No case files on record. Yet.';
      return;
    }

    document.getElementById('prev').addEventListener('click', prev);
    document.getElementById('next').addEventListener('click', next);
    document.getElementById('about-toggle').addEventListener('click', () => toggleAbout(true));
    document.getElementById('about-overlay').addEventListener('click', () => toggleAbout(false));
    window.addEventListener('keydown', onKeydown);
    window.addEventListener('hashchange', onHashChange);
    setupSwipe();

    const id = parseHashId(window.location.hash);
    const startIdx = findCaseIndex(state.quotes, id);
    show(startIdx);
  } catch (err) {
    console.error('Failed to boot:', err);
    document.getElementById('stage').textContent =
      'The campaign is temporarily off-air.';
  }
}

if (typeof window !== 'undefined') {
  window.__llmAbuse = {
    validateQuote, parseHashId, findCaseIndex, clampIndex, formatCounter,
    VALID_STYLES,
  };
}

boot();
