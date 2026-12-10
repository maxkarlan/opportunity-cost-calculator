// Isolated-world content script: shows the comparison popup when inject.js reports an ETH-spending transaction.
// Item ladder and picking logic live in items.js (loaded first via the manifest).
const FALLBACK_ETH_PRICE = 3000;
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const HOLD_MS = 1400; // how long "Hold to send" must be held
const approved = new Map(); // request id -> usd, for transactions the user chose to send

let popupOpen = false;
const queue = [];

function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['itemOverrides', 'sentLog'], (stored) => {
      const cutoff = Date.now() - THIRTY_DAYS;
      const sent30 = ((stored && stored.sentLog) || []).filter((e) => e.t > cutoff).reduce((sum, e) => sum + e.usd, 0);
      const items = eggResolveItems(stored && stored.itemOverrides);
      chrome.runtime.sendMessage({ action: 'getEthPrice' }, (response) => {
        void chrome.runtime.lastError;
        const live = response && response.ethPrice;
        resolve({ items, sent30, ethPrice: live || FALLBACK_ETH_PRICE, priceIsLive: !!live });
      });
    });
  });
}

function formatUsd(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatUsd0(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

function formatEth(n) {
  return n.toLocaleString(undefined, { maximumFractionDigits: 6 });
}

function tilesHtml({ item, count }) {
  const shown = count < 10 ? Math.round(count * 2) / 2 : Math.round(count);
  if (shown < 0.5 || shown > 12) return '';
  const full = Math.floor(shown);
  const total = full + (shown % 1 ? 1 : 0);
  let html = '';
  for (let i = 0; i < total; i++) {
    // While "Hold to send" is held, tiles disappear one by one from the last to the first
    const delay = Math.round(((total - 1 - i) / total) * HOLD_MS * 0.85);
    html += `<span class="tile${i >= full ? ' half' : ''}" style="--d:${delay}ms"><span>${item.emoji}</span></span>`;
  }
  return `<div class="tiles" aria-hidden="true">${html}</div>`;
}

function showPopup(ethAmount, { items, sent30, ethPrice, priceIsLive }) {
  return new Promise((resolve) => {
    const usd = ethAmount * ethPrice;
    const pick = eggPickComparison(usd, items);
    if (!pick) { resolve('continue'); return; }
    const { best, alternatives } = pick;
    const head = eggParts(best);
    const alts = alternatives.map((a) => escapeHtml(eggLabel(a)));
    const altLine = alts.length ? `Or ${alts.join(', or ')}.` : '';
    const ethNote = priceIsLive ? `ETH at ${formatUsd0(ethPrice)}` : `Live ETH price unavailable; estimated at ${formatUsd0(ethPrice)}`;
    const sentLine = sent30 >= 1 ? `You've already sent about <b>${formatUsd0(sent30)}</b> in the last 30 days.` : '';

    const host = document.createElement('div');
    host.id = 'egg-opportunity-host';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        :host { all: initial; }
        dialog {
          --bg: #fff; --fg: #111; --muted: #6b6b6b; --line: rgba(0,0,0,.08); --tile: #f4f4f2;
          --quiet: #f2f2f2; --primary: #111; --primary-fg: #fff; --warn: #c2410c;
          --ease-out: cubic-bezier(0.23, 1, 0.32, 1); --hold: ${HOLD_MS}ms;
          box-sizing: border-box; width: 400px; max-width: calc(100vw - 32px);
          margin: auto; padding: 24px; border: 0; border-radius: 14px;
          background: var(--bg); color: var(--fg);
          box-shadow: 0 0 0 1px var(--line), 0 24px 48px -12px rgba(0,0,0,.25);
          font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
          -webkit-font-smoothing: antialiased; text-align: left;
          pointer-events: auto !important; outline: none; user-select: none;
          opacity: 1; transform: none;
          transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out);
        }
        @starting-style { dialog[open] { opacity: 0; transform: scale(0.97) translateY(4px); } }
        dialog::backdrop { background: rgba(0,0,0,.5); transition: opacity 180ms ease; }
        @starting-style { dialog[open]::backdrop { opacity: 0; } }
        @media (prefers-color-scheme: dark) {
          dialog { --bg: #1a1a1a; --fg: #f2f2f2; --muted: #a0a0a0; --line: rgba(255,255,255,.1); --tile: #262626;
            --quiet: #2a2a2a; --primary: #f2f2f2; --primary-fg: #111; --warn: #fb923c; }
          dialog::backdrop { background: rgba(0,0,0,.65); }
        }
        * { pointer-events: auto !important; }
        .meta { color: var(--muted); font-variant-numeric: tabular-nums; margin: 0 0 12px; }
        .meta b { color: var(--fg); font-weight: 500; }
        h1 { margin: 0; font-size: 26px; line-height: 1.15; font-weight: 600; letter-spacing: -0.02em; text-wrap: balance; }
        .tiles { display: flex; flex-wrap: wrap; gap: 6px; margin: 16px 0 0; }
        .tile { width: 40px; height: 40px; border-radius: 10px; background: var(--tile); display: grid; place-items: center;
          font-size: 21px; line-height: 1; opacity: 1; transform: none;
          transition: opacity 200ms var(--ease-out), transform 200ms var(--ease-out); }
        .tile.half > span { clip-path: inset(0 50% 0 0); }
        /* Holding "send" makes the things you're giving up disappear, one at a time */
        .holding .tile { opacity: .12; transform: scale(.88); transition-delay: var(--d); }
        .alts { margin: 14px 0 0; color: var(--muted); text-wrap: pretty; }
        .sent { margin: 6px 0 0; color: var(--muted); }
        .sent b { color: var(--warn); font-weight: 500; font-variant-numeric: tabular-nums; }
        .foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px;
          margin-top: 22px; padding-top: 16px; border-top: 1px solid var(--line); }
        button { font: inherit; font-weight: 500; border: 0; border-radius: 8px; height: 36px; padding: 0 16px;
          cursor: pointer; transition: transform 140ms var(--ease-out), opacity 140ms ease; }
        button:focus-visible { outline: 2px solid #4b8bf5; outline-offset: 2px; }
        .keep { background: var(--primary); color: var(--primary-fg); }
        .keep:active { transform: scale(0.97); }
        /* The send path is deliberately the quiet, slow one */
        .send { position: relative; overflow: hidden; background: var(--quiet); color: var(--muted); touch-action: none; }
        .send .fill { position: absolute; inset: 0; display: grid; place-items: center; background: var(--warn); color: #fff;
          clip-path: inset(0 100% 0 0); transition: clip-path 200ms var(--ease-out); }
        .holding .send { transform: scale(0.97); }
        .holding .send .fill { clip-path: inset(0 0 0 0); transition: clip-path var(--hold) linear; }
        @media (hover: hover) and (pointer: fine) {
          .keep:hover { opacity: .88; }
          .send:hover { color: var(--fg); }
        }
        @media (prefers-reduced-motion: reduce) {
          dialog { transition: opacity 150ms ease; }
          @starting-style { dialog[open] { transform: none; } }
          .holding .tile, .holding .send { transform: none; }
        }
      </style>
      <dialog aria-labelledby="t">
        <p class="meta" title="${escapeHtml(ethNote)}">Sending <b>${formatEth(ethAmount)} ETH</b> · about <b>${usd >= 100 ? formatUsd0(usd) : formatUsd(usd)}</b>${priceIsLive ? '' : ' (est.)'}</p>
        <h1 id="t">You're giving up ${escapeHtml(head.n)} ${escapeHtml(head.noun)}.</h1>
        ${tilesHtml(best)}
        ${altLine ? `<p class="alts">${altLine}</p>` : ''}
        ${sentLine ? `<p class="sent">${sentLine}</p>` : ''}
        <div class="foot">
          <button class="send" aria-label="Hold to send"><span>Hold to send</span><span class="fill" aria-hidden="true">Hold to send</span></button>
          <button class="keep">Keep my ETH</button>
        </div>
      </dialog>`;

    host.style.setProperty('pointer-events', 'auto', 'important');
    const dialog = root.querySelector('dialog');
    const send = root.querySelector('.send');
    let done = false;
    let holdTimer = null;
    const endHold = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      dialog.classList.remove('holding');
    };
    const finish = (decision) => {
      if (done) return;
      done = true;
      endHold();
      try { dialog.close(); } catch (e) { /* already closed */ }
      host.remove();
      resolve(decision);
    };
    const startHold = () => {
      if (holdTimer || done) return;
      dialog.classList.add('holding');
      holdTimer = setTimeout(() => finish('continue'), HOLD_MS);
    };

    // Sending takes a deliberate press-and-hold; a quick click or a stray Enter does nothing
    send.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      try { send.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
      startHold();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) send.addEventListener(type, endHold);
    send.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) startHold(); }
    });
    send.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); });
    send.addEventListener('click', (e) => e.preventDefault());
    send.addEventListener('contextmenu', (e) => e.preventDefault());

    root.querySelector('.keep').addEventListener('click', () => finish('cancel'));
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish('cancel'); }); // Esc key
    // Stop the page's own listeners (focus traps, outside-click handlers) from seeing our events
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup', 'focusin']) {
      dialog.addEventListener(type, (e) => e.stopPropagation());
    }
    (document.body || document.documentElement).appendChild(host);
    try {
      dialog.showModal();
    } catch (e) {
      dialog.setAttribute('open', ''); // fallback: no top layer, but still visible
    }
    root.querySelector('.keep').focus(); // the easy default is not sending
  });
}

function recordSent(usd) {
  chrome.storage.local.get(['sentLog'], (stored) => {
    const cutoff = Date.now() - THIRTY_DAYS;
    const log = ((stored && stored.sentLog) || []).filter((e) => e.t > cutoff);
    log.push({ t: Date.now(), usd: Math.round(usd * 100) / 100 });
    chrome.storage.local.set({ sentLog: log });
  });
}

async function processQueue() {
  if (popupOpen || queue.length === 0) return;
  popupOpen = true;
  const { id, ethAmount } = queue.shift();
  let decision = 'continue';
  try {
    const settings = await getSettings();
    decision = await showPopup(ethAmount, settings);
    if (decision === 'continue') approved.set(id, ethAmount * settings.ethPrice);
  } catch (e) {
    console.warn('Opportunity cost popup failed, letting the transaction through:', e);
  }
  window.postMessage({ type: 'EGG_TX_DECISION', id, decision }, '*');
  popupOpen = false;
  processQueue();
}

window.addEventListener('message', (event) => {
  if (event.source !== window || !event.data) return;
  if (event.data.type === 'EGG_TX_SENT' && approved.has(event.data.id)) {
    recordSent(approved.get(event.data.id));
    approved.delete(event.data.id);
    return;
  }
  if (event.data.type !== 'EGG_TX_REQUEST') return;
  const { id, ethAmount } = event.data;
  if (typeof id !== 'string' || !(ethAmount > 0)) return;
  queue.push({ id, ethAmount });
  processQueue();
});
