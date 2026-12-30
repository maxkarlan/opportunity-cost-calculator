// Isolated-world content script. Three ways a spend reaches the popup:
//   0. inject.js reports an ETH-spending wallet transaction
//   1. main-world.js reports a browser payment sheet (Payment Request, Google Pay, Apple Pay)
//   2. a click on a checkout's final "pay" button (detect.js)
// Comparison items and picking logic live in items.js. Everything fails open.
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const HOLD_MS = 1400;          // how long "Hold to pay" must be held
const GRACE_MS = 10000;        // after you hold to pay, don't ask again for the same purchase
const DEFAULT_MIN_AMOUNT = 20; // purchases under this (USD) are never interrupted

let minAmount = DEFAULT_MIN_AMOUNT;
let enabled = true;             // the on/off switch in the toolbar popup
let consented = false;          // set on the first-run page; nothing runs before that
let graceUntil = 0;
let showing = null; // promise for the popup currently on screen
let testWanted = false; // the test mode setting
let testMode = false;   // test mode is running (needs the extension to be on)
const HERE = location.hostname.replace(/^www\./, '');
const IS_TOP = window.top === window;

function applySettings(s) {
  if (!s) return;
  if (typeof s.minAmount === 'number' && s.minAmount >= 0) minAmount = s.minAmount;
  if (typeof s.enabled === 'boolean') enabled = s.enabled;
  consented = s.consented === true;
  setTestMode(s.testMode === true);
}
const settingsReady = new Promise((resolve) => {
  chrome.storage.local.get(['minAmount', 'enabled', 'testMode', 'consented'], (s) => { applySettings(s); resolve(); });
});
function isOn() { return consented && enabled; }
chrome.storage.onChanged.addListener((changes) => {
  if (changes.minAmount) minAmount = typeof changes.minAmount.newValue === 'number' ? changes.minAmount.newValue : DEFAULT_MIN_AMOUNT;
  if (changes.enabled) enabled = changes.enabled.newValue !== false;
  if (changes.consented) consented = changes.consented.newValue === true;
  if (changes.testMode) testWanted = changes.testMode.newValue === true;
  if (changes.testMode || changes.enabled || changes.consented) setTestMode(testWanted);
});

function loadPopupData() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['itemOverrides', 'spendLog', 'sentLog', 'recentItems'], (stored) => {
      const cutoff = Date.now() - THIRTY_DAYS;
      const spent30 = [...((stored && stored.spendLog) || []), ...((stored && stored.sentLog) || [])].filter((e) => e.t > cutoff).reduce((sum, e) => sum + e.usd, 0);
      resolve({ items: eggResolveItems(stored && stored.itemOverrides), spent30, recent: (stored && stored.recentItems) || [] });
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

// ctx: { spendLabel, amount, sendLabel, keepLabel, credit } describes what is being spent and how the buttons read
function showPopup(usd, { items, spent30, recent }, ctx) {
  return new Promise((resolve) => {
    const pick = eggPickComparison(usd, items, recent);
    if (!pick) { resolve('continue'); return; }
    const { best } = pick; // one comparison only: no "or …" line under the headline
    const head = eggParts(best);
    // Remember the last few headlines so the same amount doesn't keep reading the same way
    chrome.storage.local.set({ recentItems: [best.item.id, ...(recent || []).filter((id) => id !== best.item.id)].slice(0, 8) });
    const isGiving = best.item.cat === 'give';
    const otherText = `${head.n} ${head.noun}`.replace(/^l/, 'L'); // "Less than 1 …"
    const otherSize = otherText.length > 52 ? 22 : otherText.length > 32 ? 27 : 34;
    // On a giving popup, offer to give the same amount instead (whole dollars)
    const donateAmount = Math.max(1, Math.round(usd));
    const donateUrl = `https://donate.givedirectly.org/?frequency=once&amountChosen=${donateAmount}`;
    const sentLine = spent30 >= 1 ? `You've already spent about <b>${formatUsd0(spent30)}</b> in the last 30 days.` : '';

    const host = document.createElement('div');
    host.id = 'opp-cost-host';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        :host { all: initial; }
        dialog {
          --bg: #fff; --fg: #111; --muted: #6b6b6b; --line: rgba(0,0,0,.1);
          --quiet: #f2f2f2; --primary: #111; --primary-fg: #fff; --warn: #c2410c;
          --ease-out: cubic-bezier(0.23, 1, 0.32, 1); --hold: ${HOLD_MS}ms;
          box-sizing: border-box; width: 660px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); overflow: auto;
          margin: auto; padding: 26px; border: 0; border-radius: 22px;
          background: var(--bg); color: var(--fg);
          box-shadow: 0 0 0 1px var(--line), 0 24px 48px -12px rgba(0,0,0,.25);
          font: 15px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
          -webkit-font-smoothing: antialiased; text-align: left;
          pointer-events: auto !important; outline: none; user-select: none;
          opacity: 1; transform: none;
          transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out);
        }
        @starting-style { dialog[open] { opacity: 0; transform: scale(0.97) translateY(4px); } }
        dialog::backdrop { background: rgba(0,0,0,.5); transition: opacity 180ms ease; }
        @starting-style { dialog[open]::backdrop { opacity: 0; } }
        @media (prefers-color-scheme: dark) {
          dialog { --bg: #1a1a1a; --fg: #f2f2f2; --muted: #a0a0a0; --line: rgba(255,255,255,.14);
            --quiet: #2a2a2a; --primary: #f2f2f2; --primary-fg: #111; --warn: #fb923c; }
          dialog::backdrop { background: rgba(0,0,0,.65); }
        }
        * { pointer-events: auto !important; }
        h1 { margin: 0 0 18px; font-size: 25px; line-height: 1.15; font-weight: 600; letter-spacing: -0.02em; text-wrap: balance; }
        .choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .choice { box-sizing: border-box; min-height: 256px; padding: 20px; border-radius: 16px; display: flex; flex-direction: column; }
        .order { box-shadow: inset 0 0 0 1px var(--line); }
        .other { background: var(--primary); color: var(--primary-fg); opacity: 1; transition: opacity 200ms var(--ease-out); }
        .label { margin: 0 0 8px; color: var(--muted); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
        .other .label { color: inherit; opacity: .72; }
        .big { margin: 0 0 20px; font-size: 34px; line-height: 1.08; font-weight: 600; letter-spacing: -0.03em;
          overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
        .other .big { font-size: var(--size); }
        .choice button { width: 100%; margin-top: auto; flex: none; }
        /* Holding "pay" makes the other choice fade away while its count drops */
        .holding .other { opacity: .15; transition: opacity var(--hold) linear; }
        .give { margin: 0 0 18px; }
        .give a { color: inherit; font-weight: 500; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; border-radius: 4px; }
        .give a::after { content: ' \\2192'; }
        .give a:focus-visible { outline: 2px solid #4b8bf5; outline-offset: 2px; }
        .sent { margin: 16px 0 0; color: var(--muted); }
        .sent + .sent { margin-top: 4px; }
        .sent b { color: var(--fg); font-weight: 500; font-variant-numeric: tabular-nums; }
        button { font: inherit; font-size: 16px; font-weight: 500; border: 0; border-radius: 12px; height: 48px; padding: 0 16px;
          cursor: pointer; transition: transform 140ms var(--ease-out), opacity 140ms ease; }
        button:focus-visible { outline: 2px solid #4b8bf5; outline-offset: 2px; }
        .keep { background: var(--primary-fg); color: var(--primary); }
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
          .holding .send { transform: none; }
        }
        @media (max-width: 559px) {
          dialog { padding: 20px; }
          .choices { grid-template-columns: minmax(0, 1fr); }
          .choice { min-height: 0; }
        }
      </style>
      <dialog aria-labelledby="t" aria-describedby="order other">
        <h1 id="t">Which would you rather have?</h1>
        <div class="choices">
          <div class="choice order">
            <div id="order"><p class="label">${escapeHtml(ctx.spendLabel)}</p><p class="big">${escapeHtml(ctx.amount)}</p></div>
            <button class="send" aria-label="${ctx.sendLabel}"><span>${ctx.sendLabel}</span><span class="fill" aria-hidden="true">${ctx.sendLabel}</span></button>
          </div>
          <div class="choice other" style="--size: ${otherSize}px">
            <div id="other"><p class="label">The same money</p><p class="big count">${escapeHtml(otherText)}</p></div>
            ${isGiving ? `<p class="give"><a href="${donateUrl}" target="_blank" rel="noopener noreferrer">Give ${formatUsd0(donateAmount)} through GiveDirectly instead</a></p>` : ''}
            <button class="keep">${ctx.keepLabel}</button>
          </div>
        </div>
        ${sentLine ? `<p class="sent">${sentLine}</p>` : ''}
        ${ctx.credit ? `<p class="sent">${escapeHtml(ctx.credit)}</p>` : ''}
      </dialog>`;

    host.style.setProperty('pointer-events', 'auto', 'important');
    const dialog = root.querySelector('dialog');
    const send = root.querySelector('.send');
    let done = false;
    let holdTimer = null;
    let frame = 0;
    const countEl = root.querySelector('.count');
    const other = root.querySelector('.other');
    // While "Hold to pay" is held, the count drops toward 1; letting go puts it back
    const countDown = (startedAt) => {
      const left = 1 - Math.min(1, (performance.now() - startedAt) / HOLD_MS);
      const { n, noun } = eggParts({ item: best.item, count: Math.max(1, Math.ceil(best.count * left)) });
      countEl.textContent = left > 0.98 ? otherText : `${n} ${noun}`;
      frame = requestAnimationFrame(() => countDown(startedAt));
    };
    const endHold = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      cancelAnimationFrame(frame);
      countEl.textContent = otherText;
      other.style.minHeight = '';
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
      other.style.minHeight = `${other.offsetHeight}px`; // shorter wording must not shift the buttons
      if (best.count > 1) countDown(performance.now());
      holdTimer = setTimeout(() => finish('continue'), HOLD_MS);
    };

    // Paying takes a deliberate press-and-hold; a quick click or a stray Enter does nothing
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
    const donate = root.querySelector('.give a');
    if (donate) {
      // Opens the donation page in a new tab and calls off this purchase
      donate.addEventListener('click', (e) => {
        e.preventDefault();
        window.open(donateUrl, '_blank', 'noopener,noreferrer');
        finish('cancel');
      });
    }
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
    root.querySelector('.keep').focus({ preventScroll: true }); // the easy default is not sending
  });
}

function usdText(usd) {
  return usd >= 100 ? formatUsd0(usd) : formatUsd(usd);
}

function purchaseCtx(usd, site) {
  return { spendLabel: `This order on ${site || HERE}`, amount: usdText(usd), sendLabel: 'Hold to pay', keepLabel: 'Keep my money' };
}

function ethCtx(usd, ethAmount, priceIsLive) {
  const eth = ethAmount.toLocaleString(undefined, { maximumFractionDigits: 6 });
  return { spendLabel: `Sending ${eth} ETH${priceIsLive ? '' : ' (price is a guess)'}`, amount: `About ${usdText(usd)}`, sendLabel: 'Hold to send', keepLabel: 'Keep my ETH', credit: priceIsLive ? 'ETH price powered by CoinGecko' : '' };
}

// Only the amount and the time are kept, for the 30-day total. The site is not saved.
function recordSpend(usd) {
  chrome.storage.local.get(['spendLog'], (stored) => {
    const cutoff = Date.now() - THIRTY_DAYS;
    const log = ((stored && stored.spendLog) || []).filter((e) => e.t > cutoff);
    log.push({ t: Date.now(), usd: Math.round(usd * 100) / 100 });
    chrome.storage.local.set({ spendLog: log });
  });
}

// The popup needs room. A checkout inside a small embedded frame asks the top page to show it instead.
function canShowHere() {
  return IS_TOP || (window.innerWidth >= 440 && window.innerHeight >= 560);
}

function shouldAsk(usd) {
  return isOn() && usd >= minAmount && Date.now() > graceUntil;
}

function showSomewhere(usd, ctx) {
  if (canShowHere()) return loadPopupData().then((data) => showPopup(usd, data, ctx || purchaseCtx(usd)));
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'oc-show', usd, site: HERE }, (response) => {
      // No answer (extension reloaded, top page can't run scripts): let the purchase through
      resolve(chrome.runtime.lastError || !response ? 'continue' : response.decision);
    });
  });
}

// Shows the popup (one at a time) and resolves to 'continue' or 'cancel'.
// ethCtxOrNull is set for wallet transactions: no grace period, and the spend is recorded
// later, once the wallet actually accepts the transaction.
async function gate(usd, ethCtxOrNull) {
  await settingsReady;
  if (testMode && usd < minAmount) {
    toast(`Test mode: ${formatUsd(usd)} is under your ${formatUsd0(minAmount)} minimum, so no popup. Payment blocked.`);
    return 'cancel';
  }
  if (ethCtxOrNull ? !(isOn() && usd >= minAmount) : !shouldAsk(usd)) return 'continue';
  if (showing) return showing;
  showing = (async () => {
    try {
      const decision = await showSomewhere(usd, ethCtxOrNull);
      if (decision !== 'continue') return decision;
      if (testMode) {
        toast('Test mode: that would have gone through. Nothing was bought.');
        return 'cancel';
      }
      if (!ethCtxOrNull) {
        graceUntil = Date.now() + GRACE_MS;
        recordSpend(usd);
      }
      return decision;
    } catch (e) {
      console.warn('Opportunity cost popup failed, letting the purchase through:', e);
      return testMode ? 'cancel' : 'continue';
    } finally {
      showing = null;
    }
  })();
  return showing;
}

// The top page shows popups (and test-mode notes) on behalf of small embedded frames
if (IS_TOP) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message) return false;
    if (message.type === 'oc-show-top') {
      loadPopupData()
        .then((data) => showPopup(message.usd, data, purchaseCtx(message.usd, message.site)))
        .then((decision) => sendResponse({ decision }), () => sendResponse({ decision: 'continue' }));
      return true;
    }
    if (message.type === 'oc-toast-top') toast(message.text);
    return false;
  });
}

// 0. ETH transactions reported by inject.js
const FALLBACK_ETH_PRICE = 3000;
const approvedEth = new Map(); // request id -> usd, for transactions you held to send

function getEthPrice() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'getEthPrice' }, (response) => {
      void chrome.runtime.lastError;
      const live = response && response.ethPrice;
      resolve({ ethPrice: live || FALLBACK_ETH_PRICE, priceIsLive: !!live });
    });
  });
}

window.addEventListener('message', async (event) => {
  if (event.source !== window || !event.data) return;
  if (event.data.type === 'EGG_TX_SENT' && approvedEth.has(event.data.id)) {
    recordSpend(approvedEth.get(event.data.id)); // the wallet accepted it
    approvedEth.delete(event.data.id);
    return;
  }
  if (event.data.type !== 'EGG_TX_REQUEST') return;
  const { id, ethAmount, isEth } = event.data;
  if (typeof id !== 'string' || !(ethAmount > 0)) return;
  let decision = 'continue';
  try {
    await settingsReady;
    if (isOn() && isEth) {
      const { ethPrice, priceIsLive } = await getEthPrice();
      const usd = ethAmount * ethPrice;
      decision = await gate(usd, ethCtx(usd, ethAmount, priceIsLive));
      if (decision === 'continue') approvedEth.set(id, usd);
    } else if (testMode) {
      toast('Test mode: this wallet is on a network that does not use ETH, so no popup. Transaction blocked.');
      decision = 'cancel';
    }
  } catch (e) {
    console.warn('Opportunity cost popup failed, letting the transaction through:', e);
  }
  window.postMessage({ type: 'EGG_TX_DECISION', id, decision }, '*');
});

// 1. Payment sheets reported by main-world.js
window.addEventListener('message', async (event) => {
  if (event.source !== window || !event.data || event.data.type !== 'OPP_COST_REQUEST') return;
  const { id, amount, currency } = event.data;
  if (typeof id !== 'string') return;
  // Only US dollars for now; other currencies pass through untouched
  let decision = 'continue';
  await settingsReady;
  if (currency === 'USD' && amount > 0) decision = await gate(amount);
  else if (testMode) {
    toast(`Test mode: a ${currency} payment sheet was detected. Only US dollars are supported, so no popup. Payment blocked.`);
    decision = 'cancel';
  }
  window.postMessage({ type: 'OPP_COST_DECISION', id, decision }, '*');
});

// 2. Clicks on a checkout's final pay button
window.addEventListener('click', (event) => {
  if (!event.isTrusted || !isOn()) return; // includes our own replayed click
  let button, total;
  try {
    button = ocFindPurchaseButton(event.target);
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
    total = ocFindTotal(button);
  } catch (e) {
    return;
  }
  if (testMode && (!total || total < minAmount)) {
    // Test mode never lets a recognized pay button through, and says why no popup would show
    event.preventDefault();
    event.stopImmediatePropagation();
    toast(total
      ? `Test mode: total ${formatUsd(total)} is under your ${formatUsd0(minAmount)} minimum, so no popup. Click blocked.`
      : 'Test mode: pay button recognized, but no dollar total found, so no popup would show. Click blocked.');
    return;
  }
  if (!total || !shouldAsk(total)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  gate(total).then((decision) => {
    if (decision !== 'continue' || !button.isConnected) return;
    button.click(); // replay the click the site never saw
  });
}, true);

// --- Test mode: show what the extension sees on this page, and buy nothing ---
let toastHost = null;
function toast(text) {
  if (!canShowHere()) {
    chrome.runtime.sendMessage({ type: 'oc-toast', text }, () => void chrome.runtime.lastError);
    return;
  }
  if (toastHost) toastHost.remove();
  toastHost = document.createElement('div');
  toastHost.id = 'opp-cost-toast';
  const root = toastHost.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
      div { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483647; max-width: min(520px, calc(100vw - 32px));
        background: #111; color: #fff; padding: 10px 14px; border-radius: 10px; font: 13px/1.4 system-ui, sans-serif;
        box-shadow: 0 8px 24px rgba(0,0,0,.3); pointer-events: none; }
    </style><div role="status"></div>`;
  root.querySelector('div').textContent = text;
  (document.body || document.documentElement).appendChild(toastHost);
  const mine = toastHost;
  setTimeout(() => mine.remove(), 6000);
}

let badgeHost = null;
let badgeText = null;
let scanTimer = null;
let outlined = null;

function scanForTestBadge() {
  let button = null;
  let total = null;
  try {
    for (const el of document.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]')) {
      if (!ocVisible(el)) continue;
      const hit = ocFindPurchaseButton(el);
      if (hit) { button = hit; break; }
    }
    if (button) total = ocFindTotal(button);
  } catch (e) { /* ignore */ }

  if (outlined && outlined !== button) { outlined.style.outline = outlined.dataset.ocOutline || ''; outlined = null; }
  if (button && outlined !== button) {
    button.dataset.ocOutline = button.style.outline;
    button.style.outline = '3px solid #c2410c';
    outlined = button;
  }
  if (!button && !IS_TOP) { if (badgeHost) badgeHost.style.display = 'none'; return; }
  if (!badgeHost) {
    badgeHost = document.createElement('div');
    badgeHost.id = 'opp-cost-badge';
    const root = badgeHost.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
        div { position: fixed; left: 12px; bottom: 12px; z-index: 2147483646; max-width: min(360px, calc(100vw - 24px));
          background: #fff; color: #111; padding: 8px 12px; border-radius: 10px; font: 12px/1.45 system-ui, sans-serif;
          box-shadow: 0 0 0 1px rgba(0,0,0,.1), 0 8px 24px rgba(0,0,0,.18); pointer-events: none; white-space: pre-line; }
        b { color: #c2410c; }
      </style><div><b>Opportunity Cost test mode</b>\n<span></span></div>`;
    badgeText = root.querySelector('span');
    (document.body || document.documentElement).appendChild(badgeHost);
  }
  badgeHost.style.display = '';
  let lines;
  if (!button) {
    lines = 'No pay button recognized on this page yet.\nA purchase here would NOT be caught (payment sheets like Apple Pay still are).'
      + (document.querySelector('iframe') ? '\nEmbedded frames are checked separately and outline their own button.' : '');
  } else {
    const label = ocText(button).slice(0, 40) || 'pay button';
    lines = `Pay button: "${label}" (outlined)\n`;
    if (!total) lines += 'Total: not found. No popup would show.\n';
    else if (total < minAmount) lines += `Total: ${formatUsd(total)}, under your ${formatUsd0(minAmount)} minimum. No popup would show.\n`;
    else lines += `Total: ${formatUsd(total)}. The popup will show.\n`;
    lines += 'Clicking it is safe: nothing will be bought.';
  }
  badgeText.textContent = lines;
}

function setTestMode(wanted) {
  testWanted = wanted;
  const on = wanted && isOn();
  testMode = on;
  clearInterval(scanTimer);
  scanTimer = null;
  if (on) {
    const start = () => { scanForTestBadge(); scanTimer = setInterval(scanForTestBadge, 1500); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    if (badgeHost) { badgeHost.remove(); badgeHost = null; }
    if (outlined) { outlined.style.outline = outlined.dataset.ocOutline || ''; outlined = null; }
  }
}
