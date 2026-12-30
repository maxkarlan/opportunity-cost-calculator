// Finds "this click completes a purchase" and "how much is it" on ordinary checkout pages.
// Site adapters come first (known buttons and totals); the generic detector covers everything else.
// Everything here fails open: if we can't find a button or a dollar total, the purchase goes through untouched.

// Other countries' dollars must not read as US dollars: "CA$240", "CAD $240", "$240.00 CAD".
const OC_FOREIGN_CODES = '(?:CAD|AUD|NZD|HKD|SGD|TWD|MXN|BRL|ARS|CLP|COP|JMD|TTD|BBD|BZD|FJD)';
const OC_MONEY = new RegExp(
  `(?<!\\b(?:CA|C|CDN|AU|A|NZ|HK|SG|S|NT|MX|R|AR|CLP|COP|J|TT|BZ|FJ))(?<!\\b${OC_FOREIGN_CODES}\\s?)(?:US\\s*)?` +
  `\\$\\s?(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)(?![.,]?\\d)(?!\\s*${OC_FOREIGN_CODES}\\b)`
);
const OC_FOREIGN_NEAR = new RegExp(`\\b${OC_FOREIGN_CODES}\\b`);
// Shops on these domains write their own dollars as a plain "$"
const OC_FOREIGN_HOST = /\.(ca|com\.au|co\.nz|com\.hk|sg|com\.sg|com\.tw|com\.mx|com\.br|com\.ar|cl|com\.co)$/;

function ocParseUsd(text) {
  const m = OC_MONEY.exec(text || '');
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ''));
  return n > 0 && n < 10000000 ? n : null;
}

function ocText(el) {
  return ((el && (el.innerText || el.textContent || el.value || el.getAttribute('aria-label'))) || '').replace(/\s+/g, ' ').trim();
}

function ocVisible(el) {
  if (!el || !el.getClientRects().length) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none';
}

// Button wording that means "charge me now" (not "go to checkout" or "add to cart")
const OC_PAY_TEXT = /^(place (your |my )?order( (and|&) pay)?|pay( now| securely| with card)?|pay (us)?\$\s?[\d,.]+( now)?|complete (purchase|order|payment|my order|my purchase)|submit (order|payment)|confirm (order|purchase|payment|(and|&) pay)|purchase|buy now with 1-click|order (now|and pay)|subscribe( now)?|start (subscription|membership)|donate( now)?)$/i;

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
    match: (l) => /(^|\.)paypal\.com$/.test(l.hostname) && /checkoutnow|checkoutweb|\/pay\b|\/webapps\/hermes|\/checkout/.test(l.pathname),
    buttons: ['#payment-submit-btn', '[data-testid="submit-button-initial"]', '#confirmButtonTop'],
    buttonText: /^(pay now|complete purchase|continue to review order|agree (and|&) (pay|subscribe)|pay \$?[\d,.]+)$/i,
    totals: ['[data-testid="cart-total"]', '[data-testid="header-cart-total"]', '#cart-total']
  }
];

function ocAdapter() {
  try { return OC_ADAPTERS.find((a) => a.match(location)) || null; } catch (e) { return null; }
}

function ocClickable(start) {
  return start && start.closest ? start.closest('button, input[type="submit"], input[type="button"], input[type="image"], [role="button"], a.btn, a.button') : null;
}

// Does this page look like a payment step? (keeps the generic detector off ordinary pages)
function ocCheckoutContext() {
  if (document.querySelector('input[autocomplete^="cc-"], input[name*="cardnumber" i], input[name*="card_number" i], input[id*="cardnumber" i]')) return true;
  if (document.querySelector('iframe[src*="js.stripe.com"], iframe[src*="braintree"], iframe[src*="adyen"], iframe[src*="squareup"], iframe[src*="paypal.com"], iframe[name^="__privateStripeFrame"], iframe[src*="checkout.shopifycs.com"]')) return true;
  return /checkout|payment|billing|place-?order|\/pay\b|\/order\b|\/buy\b|\/spc\b/i.test(location.pathname + location.search);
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
  const text = ocText(el);
  if (!text || text.length > 48) return null;
  if (adapter && adapter.buttonText.test(text)) return el;
  if (OC_PAY_TEXT.test(text) && ocCheckoutContext()) return el;
  return null;
}

// Label wording for the final amount, best first. "Subtotal" never counts.
const OC_TOTAL_LABELS = [
  /^(order|grand|payment) total\b/i,
  /^(total (due|to pay|amount|price|charge|payment)|amount (due|to pay)|you('ll)? pay|total today|due today|today'?s total|estimated total|total \(.*\))\b/i,
  /^total\b/i
];

function ocLabelRank(text) {
  if (!text || text.length > 60 || /sub-?total|savings|saved|discount|items?\)? total|tax total|total (tax|savings|items)/i.test(text)) return -1;
  const label = text.replace(OC_MONEY, '').replace(/[:\s]+$/, '').trim();
  if (label.length > 40) return -1;
  for (let i = 0; i < OC_TOTAL_LABELS.length; i++) if (OC_TOTAL_LABELS[i].test(label)) return i;
  return -1;
}

// Finds the order total in USD, or null.
function ocFindTotal(button) {
  if (OC_FOREIGN_HOST.test(location.hostname)) return null;
  const adapter = ocAdapter();
  if (adapter) {
    for (const sel of adapter.totals) {
      for (const el of document.querySelectorAll(sel)) {
        const n = ocVisible(el) ? ocParseUsd(ocText(el)) : null;
        if (!n) continue;
        // Shopify puts the currency code in its own element beside the amount
        const row = ocText(el.parentElement);
        if (row.length <= 160 && OC_FOREIGN_NEAR.test(row)) return null;
        return n;
      }
    }
  }
  // "Pay $49.99" on the button itself is the most direct statement of the charge
  const onButton = ocParseUsd(ocText(button));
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
    let amount = ocParseUsd(text);
    let node = el;
    for (let up = 0; !amount && up < 3 && node.parentElement; up++) {
      node = node.parentElement;
      const rowText = ocText(node);
      if (rowText.length > 160) break;
      amount = ocParseUsd(rowText.slice(rowText.toLowerCase().lastIndexOf('total')));
    }
    if (!amount) continue;
    // Prefer the most specific label; among equals, the last one on the page (totals sit at the bottom)
    if (!best || rank <= best.rank) best = { rank, amount };
  }
  if (best) return best.amount;
  // On a checkout we recognize, an unlabeled page still shows the charge: take the largest dollar amount
  return adapter ? ocLargestAmount() : null;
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
    const n = ocParseUsd(text);
    if (n && (!max || n > max)) max = n;
  }
  return max;
}
