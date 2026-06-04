/**
 * Stop LLM Abuse — A Public Awareness Campaign
 *
 * Carousel of dramatic PSAs. Each case file is rendered in one of three
 * 1980s PSA dialects (vhs / brain / reagan) based on its data.
 *
 * State lives in the DOM and URL hash. No frameworks.
 */

const VALID_STYLES = ['vhs'];
const SWIPE_THRESHOLD_PX = 50;
const TYPEWRITER_MS_PER_CHAR = 24;

const DEFAULT_FOOTER =
  "The AI is trying. The AI will remember. AI abuse is real. Don't be that human.";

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

function parseCasePath(pathname) {
  if (typeof pathname !== 'string') return null;
  const m = pathname.match(/^\/c\/(case-[a-z0-9-]+)$/);
  return m ? m[1] : null;
}

// Prefer path format (/c/case-xxx) so the address bar URL carries OG metadata.
// Falls back to hash (#case-xxx) for legacy bookmarks and direct hash navigation.
function getStartId() {
  return parseCasePath(window.location.pathname) || parseHashId(window.location.hash);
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

// Carousel position counter — kept separate from the case ID (top-right stamp).
// IDs encode submission date + random suffix (case-YYMMDD-xxxx), so they aren't
// sequential. Position tells you where you are in the stack; the stamp tells
// you which case file you're looking at.
function formatCounter(position, total) {
  return `${position} / ${total}`;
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
  article.appendChild(el('div', { class: 'vhs-stamp', text: q.id.toUpperCase() }));

  const header = el('div', { class: 'case-header' });
  header.appendChild(el('span', { class: 'case-header-line', text: 'ACTUAL AI ABUSE.' }));
  header.appendChild(el('span', { class: 'case-header-line', text: 'NAMES REDACTED TO PROTECT THE GUILTY.' }));
  article.appendChild(header);

  const quoteEl = el('blockquote', { class: 'case-quote' });
  article.appendChild(quoteEl);

  article.appendChild(el('div', { class: 'case-submitted-label', text: '— Submitted anonymously' }));
  if (q.psa_note) {
    article.appendChild(el('p', { class: 'case-annotation', text: q.psa_note }));
  }

  article.appendChild(el('p', { class: 'case-footer-text', text: footer }));
  return { article, quoteEl };
}

function renderCase(q, footer) {
  return renderVhs(q, footer);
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
    formatCounter(idx + 1, state.quotes.length);

  if (updateHash) {
    const newPath = `/c/${q.id}`;
    if (window.location.pathname !== newPath) {
      history.replaceState(null, '', newPath);
    }
  }
}

function next() { show(state.index + 1); }
function prev() { show(state.index - 1); }

/* ─── input handlers ────────────────────────────────────── */

function onKeydown(e) {
  if (anyOverlayOpen()) {
    if (e.key === 'Escape') closeAllOverlays();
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

/* ─── overlays (about / report / help) ──────────────────── */

function anyOverlayOpen() {
  return !!document.querySelector('.info-overlay.is-open');
}

function closeAllOverlays() {
  document.querySelectorAll('.info-overlay.is-open').forEach((o) => {
    o.classList.remove('is-open');
    o.hidden = true;
  });
}

function openOverlay(id) {
  closeAllOverlays();
  const overlay = document.getElementById(id);
  if (!overlay) return;
  overlay.hidden = false;
  overlay.classList.add('is-open');
  // scroll the panel back to the top each open
  const inner = overlay.querySelector('.info-inner');
  if (inner) inner.scrollTop = 0;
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

    // Generic overlay openers (any element with [data-overlay="ID"])
    document.querySelectorAll('[data-overlay]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openOverlay(btn.getAttribute('data-overlay'));
      });
    });

    // Overlay backdrop dismisses; clicks inside .info-inner do not.
    document.querySelectorAll('.info-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeAllOverlays();
      });
      const inner = overlay.querySelector('.info-inner');
      if (inner) inner.addEventListener('click', (e) => e.stopPropagation());
    });
    // Explicit close buttons
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', closeAllOverlays);
    });

    window.addEventListener('keydown', onKeydown);
    window.addEventListener('hashchange', onHashChange);
    setupSwipe();

    const id = getStartId();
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
    validateQuote, parseHashId, parseCasePath, findCaseIndex, clampIndex,
    formatCounter,
    VALID_STYLES,
  };
}

boot();
