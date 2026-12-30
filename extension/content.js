// Isolated-world content script. Two ways a spend reaches the popup:
//   1. main-world.js reports a browser payment sheet (Payment Request, Google Pay, Apple Pay)
//   2. a click on a checkout's final "pay" button (detect.js)
// Comparison items and picking logic live in items.js. Everything fails open.
const HOLD_MS = 1400;          // how long "Hold to pay" must be held
const GRACE_MS = 10000;        // after you hold to pay, don't ask again for the same purchase

let minAmount = 20;             // purchases under this (USD) are never interrupted
let enabled = true;             // the on/off switch in the toolbar popup
let consented = false;          // set on the first-run page; nothing runs before that
let graceUntil = 0;
let showing = null; // promise for the popup currently on screen
let testWanted = false; // the test mode setting
let testMode = false;   // test mode is running (needs the extension to be on)
const HERE = location.hostname.replace(/^www\./, '');
const IS_TOP = window.top === window;

function applyMinimum(s) { minAmount = ocToUsd(ocMinimum(s), ocCurrency) || 0; }
function applySettings(s) {
  if (!s) return;
  applyMinimum(s);
  if (typeof s.enabled === 'boolean') enabled = s.enabled;
  consented = s.consented === true;
  setTestMode(s.testMode === true);
}
const settingsReady = Promise.all([
  chrome.storage.local.get(['minAmount', 'minCurrency', 'enabled', 'testMode', 'consented']), ocReady, ocCurrencyReady
]).then(([s]) => applySettings(s), () => {});
function isOn() { return consented && enabled; }
chrome.storage.onChanged.addListener((changes) => {
  if (changes.minAmount || changes.minCurrency || changes.currency) chrome.storage.local.get(['minAmount', 'minCurrency']).then(applyMinimum);
  if (changes.languageText && badgeHost) { badgeHost.remove(); badgeHost = null; } // redrawn in the new language
  if (changes.enabled) enabled = changes.enabled.newValue !== false;
  if (changes.consented) consented = changes.consented.newValue === true;
  if (changes.testMode) testWanted = changes.testMode.newValue === true;
  if (changes.testMode || changes.enabled || changes.consented) setTestMode(testWanted);
});

function loadPopupData() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['itemOverrides', 'recentItems', 'givingMode', 'customItems'], (stored) => {
      resolve({ items: eggResolveItems(stored && stored.itemOverrides, stored && stored.givingMode, stored && stored.customItems), recent: (stored && stored.recentItems) || [] });
    });
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatUsd0(n) {
  return n.toLocaleString(ocLocale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

// ctx: { spendLabel, amount, sendLabel, keepLabel, credit } describes what is being spent and how the buttons read
function showPopup(usd, { items, recent }, ctx) {
  return new Promise((resolve) => {
    const pick = eggPickComparison(usd, items, recent);
    if (!pick) { resolve('continue'); return; }
    const { best } = pick; // one comparison only: no "or …" line under the headline
    // Remember the last few headlines so the same amount doesn't keep reading the same way
    chrome.storage.local.set({ recentItems: [best.item.id, ...(recent || []).filter((id) => id !== best.item.id)].slice(0, 8) });
    const isGiving = best.item.cat === 'give';
    const otherText = eggText(best);
    const width = [...otherText].reduce((sum, c) => sum + (c > '\u2e80' ? 2 : 1), 0); // Japanese characters are twice as wide
    const otherSize = width > 52 ? 22 : width > 32 ? 27 : 34;
    // On a giving popup, offer to give the same amount instead (whole dollars)
    const donateAmount = Math.max(1, Math.round(usd));
    const donateText = formatUsd0(donateAmount).replace(/^\$/, [ocCurrency, ctx.currency || 'USD'].some((c) => c !== 'USD') ? 'US$$' : '$$');
    const inYours = ctx.currency && ctx.currency !== ocCurrency ? `≈ ${ocShowUsd(usd)}` : ''; // a shop in another currency than yours
    const charity = isGiving && eggCharity(best.item, donateAmount);

    const host = document.createElement('div');
    host.id = 'opp-cost-host';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        :host { all: initial; }
        dialog {
          --bg: #fff; --fg: #111; --muted: #6b6b6b; --line: rgba(0,0,0,.1);
          --quiet: #f4f4f3; --raised: #fff; --other: #111; --other-fg: #fff; --go: #34d399; --warn: #c2410c;
          --ease-out: cubic-bezier(0.23, 1, 0.32, 1); --hold: ${HOLD_MS}ms;
          box-sizing: border-box; width: 660px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); overflow: auto;
          margin: auto; padding: 24px; border: 0; border-radius: 28px;
          background: var(--bg); color: var(--fg);
          box-shadow: 0 0 0 1px var(--line), 0 2px 6px rgba(0,0,0,.08), 0 32px 64px -16px rgba(0,0,0,.35);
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
            --quiet: #262626; --raised: #363636; --other: #000; --warn: #c2410c; }
          dialog::backdrop { background: rgba(0,0,0,.65); }
        }
        * { pointer-events: auto !important; }
        header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin: 0 4px 20px; }
        .seesaw { flex: none; width: 44px; height: 32px; overflow: visible; }
        .seesaw .beam { transform-origin: 22px 19px; transition: transform 200ms var(--ease-out); }
        .seesaw .block { fill: #10b981; }
        h1 { margin: 0; font-size: 26px; line-height: 1.15; font-weight: 600; letter-spacing: -0.02em; text-wrap: balance; }
        :lang(ja) { word-break: auto-phrase; }
        .choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .choice { box-sizing: border-box; min-height: 248px; padding: 20px; border-radius: 18px; display: flex; flex-direction: column; }
        .order { background: var(--quiet); }
        .other { background: var(--other); color: var(--other-fg); opacity: 1; transition: opacity 200ms var(--ease-out); }
        .label { margin: 0 0 8px; color: var(--muted); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
        .other .label { color: var(--go); }
        .big { margin: 0 0 20px; font-size: 34px; line-height: 1.08; font-weight: 600; letter-spacing: -0.03em;
          overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
        .big + .label { margin: -14px 0 20px; }
        .other .big { font-size: var(--size); }
        .choice button { width: 100%; margin-top: auto; flex: none; }
        /* Holding "pay" makes the other choice fade away while its count drops */
        .holding .other { opacity: .15; transition: opacity var(--hold) linear; }
        /* ...and the seesaw, level until now, tips towards the order */
        .holding .seesaw .beam { transform: rotate(-16deg); transition: transform var(--hold) linear; }
        .give { margin: 0 0 18px; }
        .give a { color: inherit; font-weight: 500; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; border-radius: 4px; }
        .give a::after { content: ' \\2192'; }
        .give a:focus-visible { outline: 2px solid #4b8bf5; outline-offset: 2px; }
        .credit { margin: 16px 0 0; color: var(--muted); }
        button { font: inherit; font-size: 16px; font-weight: 500; border: 0; border-radius: 13px; height: 48px; padding: 0 16px;
          cursor: pointer; transition: transform 140ms var(--ease-out), opacity 140ms ease; }
        button:focus-visible { outline: 2px solid #4b8bf5; outline-offset: 2px; }
        .keep { background: var(--go); color: #06281c; font-weight: 600; }
        .keep:active { transform: scale(0.97); }
        /* The send path is deliberately the quiet, slow one */
        .send { position: relative; overflow: hidden; background: var(--raised); color: var(--muted); box-shadow: 0 0 0 1px var(--line); touch-action: none; }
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
          .holding .send, .holding .seesaw .beam { transform: none; }
        }
        @media (max-width: 559px) {
          dialog { padding: 20px; }
          .choices { grid-template-columns: minmax(0, 1fr); }
          .choice { min-height: 0; }
        }
      </style>
      <dialog lang="${OC_LANG}" aria-labelledby="t" aria-describedby="order other">
        <header>
          <h1 id="t">${escapeHtml(ocMsg('q'))}</h1>
          <svg class="seesaw" viewBox="0 0 44 32" fill="currentColor" aria-hidden="true">
            <path d="M22 23l5.500 7h-11z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
            <g class="beam"><rect x="2" y="17" width="40" height="4" rx="2"/><circle cx="8.500" cy="9.500" r="5.500"/><rect class="block" x="30" y="4" width="11" height="11" rx="2.700"/></g>
          </svg>
        </header>
        <div class="choices">
          <div class="choice order">
            <div id="order"><p class="label">${escapeHtml(ctx.spendLabel)}</p><p class="big">${escapeHtml(ctx.amount)}</p>${inYours ? `<p class="label">${escapeHtml(inYours)}</p>` : ''}</div>
            <button class="send" aria-label="${escapeHtml(ctx.sendLabel)}"><span>${escapeHtml(ctx.sendLabel)}</span><span class="fill" aria-hidden="true">${escapeHtml(ctx.sendLabel)}</span></button>
          </div>
          <div class="choice other" style="--size: ${otherSize}px">
            <div id="other"><p class="label">${escapeHtml(ocMsg('same'))}</p><p class="big count">${escapeHtml(otherText)}</p></div>
            ${isGiving ? `<p class="give"><a href="${escapeHtml(charity.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ocMsg('give', donateText, charity.name))}</a></p>` : ''}
            <button class="keep">${escapeHtml(ctx.keepLabel)}</button>
          </div>
        </div>
        ${ctx.credit ? `<p class="credit">${escapeHtml(ctx.credit)}</p>` : ''}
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
      countEl.textContent = left > 0.98 ? otherText : eggText({ item: best.item, count: Math.max(1, Math.ceil(best.count * left)) });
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
        window.open(charity.url, '_blank', 'noopener,noreferrer');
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

// purchase: { amount, currency, usd, site, later }. later is the pay-later company's name, on its own pages.
function purchaseCtx({ amount, currency, site, later }) {
  return {
    spendLabel: later ? ocMsg('later', later) : ocMsg('order', site || HERE),
    amount: ocFormatMoney(amount, currency), currency, sendLabel: ocMsg('hold'), keepLabel: ocMsg('keep')
  };
}

// The popup needs room. A checkout inside a small embedded frame asks the top page to show it instead.
function canShowHere() {
  return IS_TOP || (window.innerWidth >= 440 && window.innerHeight >= 560);
}

function shouldAsk(usd) {
  return isOn() && usd >= minAmount && Date.now() > graceUntil;
}

function showSomewhere(usd, customCtx, purchase) {
  if (canShowHere()) return loadPopupData().then((data) => showPopup(usd, data, customCtx || purchaseCtx(purchase)));
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'oc-show', purchase: { ...purchase, site: HERE } }, (response) => {
      // No answer (extension reloaded, top page can't run scripts): let the purchase through
      resolve(chrome.runtime.lastError || !response ? 'continue' : response.decision);
    });
  });
}

// Paying by PayPal or a pay-later company often takes two final buttons: the shop's, then theirs.
// If you just held to pay about this much, don't ask or count it again. Plans can add interest.
const SAME_PURCHASE_MS = 15 * 60 * 1000;
async function alreadyHeld(usd, adapter) {
  const { lastHeld } = await chrome.storage.local.get('lastHeld');
  if (!adapter || !lastHeld || Date.now() - lastHeld.t > SAME_PURCHASE_MS) return false;
  const ratio = usd / lastHeld.usd;
  if (lastHeld.donation) return ratio > 0.97 && ratio < 1.1; // some charities add the card fee
  if (!adapter.hosted) return false;
  return adapter.later ? ratio > 0.9 && ratio < 1.4 : ratio > 0.97 && ratio < 1.03;
}

// Shows the popup (one at a time) and resolves to 'continue' or 'cancel'.
// customCtx is set by callers with their own wording and bookkeeping: no grace period, and
// they record the spend themselves.
async function gate(usd, customCtx, purchase) {
  await settingsReady;
  if (isOn() && !(purchase && purchase.clicked) && ocDonationPage()) { // clicks were checked already
    if (testMode) toast(ocMsg('t_donation'));
    return testMode ? 'cancel' : 'continue';
  }
  if (testMode && usd < minAmount) {
    toast(ocMsg('t_under', ocShowUsd(usd), ocShowUsd(minAmount, true)));
    return 'cancel';
  }
  if (customCtx ? !(isOn() && usd >= minAmount) : !shouldAsk(usd)) return 'continue';
  if (showing) return showing;
  showing = (async () => {
    try {
      if (!customCtx && !testMode && await alreadyHeld(usd, ocAdapter())) return 'continue';
      const decision = await showSomewhere(usd, customCtx, purchase);
      if (decision !== 'continue') return decision;
      if (testMode) {
        toast(ocMsg('t_done'));
        return 'cancel';
      }
      if (!customCtx) {
        graceUntil = Date.now() + GRACE_MS;
        chrome.storage.local.set({ lastHeld: { t: Date.now(), usd } });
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
        .then((data) => showPopup(message.purchase.usd, data, purchaseCtx(message.purchase)))
        .then((decision) => sendResponse({ decision }), () => sendResponse({ decision: 'continue' }));
      return true;
    }
    if (message.type === 'oc-toast-top') toast(message.text);
    return false;
  });
}

// 1. Payment sheets reported by main-world.js
window.addEventListener('message', async (event) => {
  if (event.source !== window || !event.data || event.data.type !== 'OPP_COST_REQUEST') return;
  const { id, amount, currency } = event.data;
  if (typeof id !== 'string') return;
  // Currencies without a built-in rate pass through untouched
  const usd = ocToUsd(amount, currency);
  let decision = 'continue';
  await settingsReady;
  if (usd) decision = await gate(usd, null, { amount, currency, usd });
  else if (testMode) {
    toast(ocMsg('t_currency', currency));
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
    const giving = button || ocClickable(event.target);
    if (giving && ocIsDonation(giving)) {
      // Donations go straight through. The amount is noted so that a PayPal or Stripe page that
      // finishes this donation doesn't ask either.
      if (button && testMode) {
        event.preventDefault();
        event.stopImmediatePropagation();
        toast(ocMsg('t_donation'));
      } else if (!testMode) {
        // On a shop's page, "Donate" adds a dollar to an order. Only its own amount is the donation, never the order total.
        const given = ocDonationPage(giving) ? (button || ocDonationWords(giving)) && ocFindTotal(giving) : ocParseMoney(ocText(giving));
        if (given) chrome.storage.local.set({ lastHeld: { t: Date.now(), usd: given.usd, donation: true } });
      }
      return;
    }
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
    total = ocFindTotal(button);
  } catch (e) {
    return;
  }
  if (testMode && (!total || total.usd < minAmount)) {
    // Test mode never lets a recognized pay button through, and says why no popup would show
    event.preventDefault();
    event.stopImmediatePropagation();
    toast(total
      ? ocMsg('t_under', ocFormatMoney(total.amount, total.currency), ocShowUsd(minAmount, true))
      : ocMsg('t_nototal'));
    return;
  }
  if (!total || !shouldAsk(total.usd)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const adapter = ocAdapter();
  const later = adapter && adapter.later ? adapter.name : null;
  gate(total.usd, null, { amount: total.amount, currency: total.currency, usd: total.usd, later, clicked: true }).then((decision) => {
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
      </style><div><b>${escapeHtml(ocMsg('b_title'))}</b>\n<span></span></div>`;
    badgeText = root.querySelector('span');
    (document.body || document.documentElement).appendChild(badgeHost);
  }
  badgeHost.style.display = '';
  let lines;
  if (!button) {
    lines = ocMsg('b_none') + (document.querySelector('iframe') ? `\n${ocMsg('b_frames')}` : '');
  } else {
    const label = ocText(button).slice(0, 40) || '?';
    lines = `${ocMsg('b_button', label)}\n`;
    if (ocIsDonation(button)) lines += ocMsg('b_donation');
    else if (!total) lines += ocMsg('b_nototal');
    else if (total.usd < minAmount) lines += ocMsg('b_under', ocFormatMoney(total.amount, total.currency), ocShowUsd(minAmount, true));
    else lines += ocMsg('b_ok', ocFormatMoney(total.amount, total.currency));
    lines += `\n${ocMsg('b_safe')}`;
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
