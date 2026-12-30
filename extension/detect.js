// Finds "this click completes a purchase" and "how much is it" on ordinary checkout pages.
// Site adapters come first (known buttons and totals); the generic detector covers everything else.
// Wording here is English; words.js has the other languages.
// Everything here fails open: if we can't find a button or a total, the purchase goes through untouched.

function ocText(el) {
  return ((el && (el.innerText || el.textContent || el.value || el.getAttribute('aria-label'))) || '').replace(/\s+/g, ' ').trim();
}

function ocVisible(el) {
  if (!el || !el.getClientRects().length) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none';
}

// Button wording that means "charge me now" (not "go to checkout" or "add to cart").
// A trailing amount ("Place order for $49.99") is cut off before matching.
const OC_PAY_TEXT = /^(place (your |my )?order( (and|&) pay)?|pay( now| securely| with card| in full| (your |the )?(deposit|balance|total))?|(make|submit|complete|confirm) (a |your |my )?payment|(complete|submit|confirm|finish|finali[sz]e|send) (your |my |the )?(order|purchase|checkout)|(confirm|agree|finish|book|order|reserve|subscribe|review) (and|&) (pay|purchase|buy)|(confirm|request to book) (and|&) pay|purchase( now| tickets?)?|buy now with 1-click|order now|(complete|confirm) (your |my |the )?(booking|reservation|trip|donation|pledge)|subscribe( now)?|start (subscription|membership)|(donate|give|pledge)( now)?)$/i;
// Wording that is just as common on pages where nothing is charged yet. These only count
// when card fields or an embedded card form are on the page.
const OC_MAYBE_PAY_TEXT = /^(buy( now| tickets?)?|book( now| it| (my |your )?(flight|trip|stay|room))?|reserve( now)?|request to book|upgrade( now)?|join( now)?|confirm( plan| subscription)?|get tickets|submit)$/i;

function ocPayWords(text) {
  const money = ocParseMoney(text);
  if (!money || !/^( ?\))?( now)?$/i.test(text.slice(money.end))) return text;
  return text.slice(0, money.start).replace(/[\s:•·|(–—-]*(\bfor)?[\s:•·|(–—-]*$/i, '');
}

// In other languages the amount can sit in the middle: "Jetzt 49,99 € bezahlen", "¥5,000を支払う"
function ocOtherWords(text) {
  const money = ocParseMoney(text);
  const words = money ? `${text.slice(0, money.start)} ${text.slice(money.end)}` : text;
  return words.replace(/^[\s:•·|(–—-]*(を)?/, '').replace(/[\s:•·|(–—!)-]*(\s(por|de|pour|für|per|di|voor|van))?[\s:•·|(–—!)-]*$/i, '').replace(/\s+/g, ' ');
}

// Matches a pay-later company's checkout pages, not its marketing or account pages, where people pay
// off things they already bought.
function ocLaterAdapter(name, host) {
  return {
    name,
    hosted: true,
    later: true,
    match: (l) => host.test(l.hostname) && !/\/(account|orders|loans|dashboard|settings|help)\b/i.test(l.pathname)
      && (/^(pay|payments?|checkout)[.-]/i.test(l.hostname) || /checkout|purchase|\/apps\/|\/pay(ments?)?\b/i.test(l.pathname)),
    buttons: [],
    buttonText: /^(?!.*\b(phone|email|code|identity|number|address|details|card|bank|password|later|info|over|months?|in \d+|in full)\b)(pay|confirm|place|complete|agree|accept|submit|buy|purchase|finish|authori[sz]e)\b/i,
    totals: []
  };
}

const OC_ADAPTERS = [
  {
    name: 'Amazon',
    match: (l) => /(^|\.)amazon\.[a-z.]+$/.test(l.hostname),
    buttons: ['input[name="placeYourOrder1"]', '#placeOrder', '#submitOrderButtonId', '#bottomSubmitOrderButtonId', '[data-testid="place-order-button"]'],
    buttonText: /^place your order( and pay)?$/i,
    totals: ['#subtotals-marketplace-table .grand-total-price', '.grand-total-price', '[data-testid="order-total"]']
  },
  {
    name: 'Shopify',
    match: (l) => /\/checkouts?\//.test(l.pathname) && (/shopify|shop\.app/.test(l.hostname) || !!document.querySelector('script[src*="cdn.shopify.com"], link[href*="cdn.shopify.com"], meta[name="shopify-checkout-api-token"]')),
    buttons: ['#checkout-pay-button', 'button[data-trekkie-id="submit_button"]'],
    buttonText: /^(pay now|complete order|complete purchase)$/i,
    totals: ['[data-checkout-payment-due-target]', '.payment-due__price', '.total-recap__final-price']
  },
  {
    name: 'Stripe',
    match: (l) => /(^|\.)stripe\.com$/.test(l.hostname) || !!document.querySelector('.SubmitButton, [data-testid="hosted-payment-submit-button"]'),
    buttons: ['.SubmitButton', '[data-testid="hosted-payment-submit-button"]'],
    buttonText: /^(pay|subscribe|donate|start trial|book)\b/i,
    totals: ['#ProductSummary-totalAmount', '.ProductSummary-totalAmount', '#OrderDetails-TotalAmount', '.OrderDetails-total', '[data-testid="product-summary-total-amount"]']
  },
  {
    name: 'PayPal',
    hosted: true,
    match: (l) => /(^|\.)paypal\.com$/.test(l.hostname) && /checkoutnow|checkoutweb|\/pay\b|\/webapps\/hermes|\/checkout/.test(l.pathname),
    buttons: ['#payment-submit-btn', '[data-testid="submit-button-initial"]', '#confirmButtonTop'],
    buttonText: /^(pay now|complete purchase|continue to review order|agree (and|&) (pay|subscribe)|pay \$?[\d,.]+)$/i,
    totals: ['[data-testid="cart-total"]', '[data-testid="header-cart-total"]', '#cart-total']
  },
  // Pay-later companies' own pages, where you agree to the plan
  ocLaterAdapter('Klarna', /(^|\.)klarna\.com$/),
  ocLaterAdapter('Affirm', /(^|\.)affirm\.(com|ca)$/),
  ocLaterAdapter('Afterpay', /(^|\.)afterpay\.com$/),
  ocLaterAdapter('Clearpay', /(^|\.)clearpay\.(co\.uk|com)$/),
  ocLaterAdapter('Zip', /(^|\.)(zip\.co|quadpay\.com)$/),
  ocLaterAdapter('Sezzle', /(^|\.)sezzle\.com$/)
];

function ocAdapter() {
  try { return OC_ADAPTERS.find((a) => a.match(location)) || null; } catch (e) { return null; }
}

function ocClickable(start) {
  return start && start.closest ? start.closest('button, input[type="submit"], input[type="button"], input[type="image"], [role="button"], a.btn, a.button') : null;
}

// Card fields, or a payment company's embedded card form
function ocCardForm() {
  return !!document.querySelector('input[autocomplete^="cc-"], input[name*="cardnumber" i], input[name*="card_number" i], input[id*="cardnumber" i]')
    || !!document.querySelector(['js.stripe.com', 'braintree', 'adyen', 'squareup', 'squarecdn', 'paypal.com', 'checkout.shopifycs.com', 'checkout.com', 'cybersource',
      'spreedly', 'worldpay', 'authorize.net', 'recurly', 'chargebee'].map((host) => `iframe[src*="${host}"]`).join(',') + ',iframe[name^="__privateStripeFrame"]');
}

// Does this page look like a payment step? (keeps the generic detector off ordinary pages)
function ocCheckoutContext() {
  return ocCardForm()
    || /^(checkout|pay|payments?|secure|buy|book|booking)\./i.test(location.hostname)
    || /checkout|payment|billing|place-?order|\/pay\b|\/order\b|\/buy\b|\/spc\b|\/book(ing)?s?\b|reservation|\/donate\b/i.test(location.pathname + location.search)
    || OC_CHECKOUT_PATH.test(ocPath());
}

function ocPath() {
  try { return decodeURIComponent(location.pathname); } catch (e) { return location.pathname; }
}

// "Confirm" on a pay-later page can also mean confirming a phone number or a texted code
function ocSignInStep() {
  return [...document.querySelectorAll('input[type="tel"], input[type="password"], input[type="email"], input[autocomplete="one-time-code"]')].some(ocVisible);
}

// "Place order with $1 donation" and "Donate $1 and place order" are both "Place order", and $1 isn't the total
function ocButtonText(el) {
  return ocText(el)
    .replace(/\s*(\+|\bwith\b|\band\b|&|\bincluding\b|\bplus\b)\s*((a|my|your|donate|add|round up)\s+)*[$€£]?[\d.,]*\s*(donation|donate|round[- ]up|to charity|for charity)( to charity)?$/i, '')
    .replace(/^(donate|give|round up|add)\b.{0,24}?\s(and|&|\+)\s+(?=(place|complete|submit|confirm|pay|buy|check ?out)\b)/i, '');
}

// Returns the purchase button for a click target, or null.
function ocFindPurchaseButton(target) {
  const adapter = ocAdapter();
  if (adapter) {
    for (const sel of adapter.buttons) {
      const hit = target.closest && target.closest(sel);
      if (hit) return hit;
    }
  }
  const el = ocClickable(target);
  if (!el) return null;
  const text = ocButtonText(el);
  if (!text || text.length > 48) return null;
  if (adapter && adapter.later) {
    const final = adapter.buttonText.test(text) || (OC_LATER_WORDS.test(ocOtherWords(text)) && !OC_LATER_NOT_WORDS.test(text));
    return final && !ocSignInStep() ? el : null;
  }
  if (adapter && adapter.buttonText.test(text)) return el;
  const words = ocPayWords(text);
  if (!words) return null;
  if (OC_PAY_TEXT.test(words) && ocCheckoutContext()) return el;
  if (OC_MAYBE_PAY_TEXT.test(words) && ocCardForm()) return el;
  const other = ocOtherWords(text);
  if (OC_PAY_WORDS.test(other) && ocCheckoutContext()) return el;
  if (OC_MAYBE_PAY_WORDS.test(other) && ocCardForm()) return el;
  return null;
}

// Label wording for the final amount, best first. "Subtotal" never counts.
const OC_TOTAL_LABELS = [
  /^(order|grand|payment|trip|booking|reservation|donation) total\b/i,
  /^(total (due|to pay|amount|price|charge|payment)|amount (due|to pay)|you('ll)? pay|total today|due (today|now)|today'?s total|estimated total|total \(.*\))\b/i,
  /^total\b/i
];

function ocWithoutMoney(text) {
  const money = ocParseMoney(text);
  return money ? text.slice(0, money.start) + text.slice(money.end) : text;
}

function ocLabelRank(text) {
  if (!text || text.length > 60 || /sub-?total|savings|saved|discount|items?\)? total|tax total|total (tax|savings|items)/i.test(text) || OC_NOT_TOTAL_WORDS.test(text)) return -1;
  const label = ocWithoutMoney(text).replace(/[:\s]+$/, '').trim();
  if (label.length > 40) return -1;
  for (let i = 0; i < OC_TOTAL_LABELS.length; i++) if (OC_TOTAL_LABELS[i].test(label) || OC_TOTAL_WORDS[i].test(label)) return i;
  return -1;
}

// Finds the order total as { amount, currency, usd }, or null.
function ocFindTotal(button) {
  const adapter = ocAdapter();
  if (adapter && adapter.later) return ocLaterTotal();
  if (adapter) {
    for (const sel of adapter.totals) {
      for (const el of document.querySelectorAll(sel)) {
        const money = ocVisible(el) ? ocMoneyIn(el, ocText(el)) : null;
        if (money) return money;
      }
    }
  }
  // "Pay $49.99" on the button itself is the most direct statement of the charge
  const onButton = ocParseMoney(ocButtonText(button));
  if (onButton) return onButton;

  let best = null;
  const candidates = document.querySelectorAll('span, div, td, th, dt, dd, p, strong, b, label, h1, h2, h3, h4, h5, h6, li');
  let seen = 0;
  for (const el of candidates) {
    if (++seen > 20000) break;
    if (el.childElementCount > 3) continue;
    const text = ocText(el);
    const rank = ocLabelRank(text);
    if (rank < 0 || !ocVisible(el)) continue;
    // The amount is in the label element itself, or in the smallest surrounding row
    let amount = ocMoneyIn(el, text);
    let node = el;
    for (let up = 0; !amount && up < 3 && node.parentElement; up++) {
      node = node.parentElement;
      const rowText = ocText(node);
      if (rowText.length > 160) break;
      amount = ocMoneyIn(node, rowText.slice(Math.max(0, rowText.lastIndexOf(text))));
    }
    if (!amount) continue;
    // Prefer the most specific label; among equals, the last one on the page (totals sit at the bottom)
    if (!best || rank <= best.rank) best = { rank, amount };
  }
  if (best) return best.amount;
  // On a checkout we recognize, an unlabeled page still shows the charge: take the largest amount
  return adapter ? ocLargestAmount() : null;
}

// On a pay-later page the amount that matters is everything you'll pay, not today's installment:
// "4 payments of $25" is $100. Credit limits and offers don't count.
const OC_PLAN = /(\d{1,2})\s*(?:x|×|(?:[a-z-]+\s){0,3}(?:payments?|instal?lments?))\s*(?:of\s*)?(?=\D{0,5}\d)/i;
function ocLaterTotal() {
  let max = null;
  let seen = 0;
  const consider = (money) => { if (money && (!max || money.usd > max.usd)) max = money; };
  for (const el of document.querySelectorAll('span, div, td, th, dd, dt, p, strong, b, li, label, h1, h2, h3, h4')) {
    if (++seen > 20000) break;
    if (el.childElementCount > 3) continue;
    const text = ocText(el);
    if (!text || text.length > 120 || !ocVisible(el)) continue;
    const around = el.parentElement ? ocText(el.parentElement) : '';
    const near = around.length <= 160 ? around : text;
    if (/limit|available|up to|spending power|credit line|\bsave|minimum/i.test(near) || OC_NOT_PLAN_WORDS.test(near)) continue;
    const plan = OC_PLAN.exec(text) || OC_PLAN_WORDS.exec(text);
    const times = plan && Number(plan[1] || plan[2]);
    const each = plan && ocMoneyIn(el, text.slice(plan.index + plan[0].length));
    if (each) consider({ ...each, amount: each.amount * times, usd: each.usd * times });
    if (el.childElementCount === 0) consider(ocMoneyIn(el, text));
  }
  return max;
}

function ocLargestAmount() {
  let max = null;
  let seen = 0;
  for (const el of document.querySelectorAll('span, div, td, th, dd, p, strong, b, h1, h2, h3, h4')) {
    if (++seen > 20000) break;
    if (el.childElementCount > 0) continue;
    const text = ocText(el);
    if (!text || text.length > 40 || !ocVisible(el)) continue;
    if (getComputedStyle(el).textDecorationLine.includes('line-through')) continue; // crossed-out old price
    const money = ocMoneyIn(el, text);
    if (money && (!max || money.usd > max.usd)) max = money;
  }
  return max;
}
