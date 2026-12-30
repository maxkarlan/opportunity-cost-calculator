// Reads amounts like "€1.234,56", "CA$240" or "240 kr", and turns them into US dollars.
// Comparison prices are in US dollars, so every amount is converted before comparing.

// Units per euro: European Central Bank reference rates, December 29, 2026. Built in, so nothing has
// to be looked up online. A few percent of drift doesn't matter next to ballpark comparison prices;
// refresh these with each release.
const OC_PER_EUR = {
  EUR: 1, USD: 1.0662, JPY: 173.57, CZK: 24.544, DKK: 7.4758, GBP: 0.83415, HUF: 365.35, PLN: 4.435, RON: 5.3496,
  SEK: 11.238, CHF: 0.9242, ISK: 135.6, NOK: 10.6435, TRY: 55.0983, AUD: 1.6385, BRL: 6.0564, CAD: 1.5336, CNY: 7.1143,
  HKD: 8.3566, IDR: 19694.42, ILS: 3.5393, INR: 99.767, KRW: 1419.4, MXN: 21.2143, MYR: 4.4349, NZD: 1.9868, PHP: 68.513,
  SGD: 1.3864, THB: 36.224, ZAR: 19.0686
};
// Recognized so they are never mistaken for US dollars, but there is no rate for them
const OC_NO_RATE = ['TWD', 'ARS', 'CLP', 'COP', 'JMD', 'TTD', 'BBD', 'BZD', 'FJD', 'DOP', 'PEN', 'UYU', 'AED', 'SAR', 'QAR', 'EGP', 'NGN', 'KES', 'PKR', 'VND', 'UAH', 'BGN', 'RUB'];

// null: a known symbol without a rate. '?': depends on the page (see ocResolveSymbol).
const OC_SYMBOLS = {
  'US$': 'USD', 'CDN$': 'CAD', 'CA$': 'CAD', 'C$': 'CAD', 'AU$': 'AUD', 'A$': 'AUD', 'NZ$': 'NZD', 'HK$': 'HKD', 'SG$': 'SGD', 'S$': 'SGD',
  'MX$': 'MXN', 'R$': 'BRL', 'NT$': null, 'RD$': null, 'TT$': null, 'BZ$': null, 'AR$': null, 'COL$': null, 'J$': null, 'FJ$': null,
  '$': '?', '¥': '?', '￥': '?', 'kr.': '?', 'kr': '?', 'Kr': '?',
  '€': 'EUR', '£': 'GBP', '₹': 'INR', 'Rs.': 'INR', 'Rs': 'INR', '₩': 'KRW', '円': 'JPY', '元': 'CNY', 'zł': 'PLN', 'Kč': 'CZK', 'Ft': 'HUF', 'lei': 'RON',
  '₺': 'TRY', 'TL': 'TRY', '₪': 'ILS', '฿': 'THB', '₱': 'PHP', 'RM': 'MYR', 'Rp': 'IDR', '₫': null, '₽': null, '₴': null, '₦': null
};
// Where "1.234" means one thousand two hundred thirty-four
const OC_DOT_GROUPS = new Set(['EUR', 'BRL', 'DKK', 'NOK', 'SEK', 'ISK', 'PLN', 'CZK', 'HUF', 'RON', 'TRY', 'IDR', 'CHF']);
const OC_SPACE_GROUPS = new Set(['EUR', 'NOK', 'SEK', 'DKK', 'ISK', 'PLN', 'CZK', 'HUF', 'CHF', 'ZAR', 'CAD']);

const OC_CODE = `(?<![A-Za-z])(?:${[...Object.keys(OC_PER_EUR), ...OC_NO_RATE].join('|')})(?![A-Za-z])`;
const ocSymbolPattern = Object.keys(OC_SYMBOLS).sort((a, b) => b.length - a.length)
  .map((s) => (/^[A-Za-z]/.test(s) ? '(?<![A-Za-z])' : '') + s.replace(/[$.]/g, '\\$&') + (/[A-Za-złč]$/.test(s) ? '(?![A-Za-zà-ž])' : '')).join('|');
const OC_NUMBER = "\\d{1,3}(?: \\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,'’]\\d{2,3})*(?:[.,]\\d{1,2})?";
const ocMoneyPattern = (number) => new RegExp(
  `(?:(${OC_CODE})\\s?)?(?:(${ocSymbolPattern})\\s?)?(?<![\\d.,])(${number})(?![.,]?\\d)(?:\\s?(${ocSymbolPattern})(?!\\d))?(?:\\s?(${OC_CODE}))?`, 'g');
const OC_MONEY_SPACED = ocMoneyPattern(OC_NUMBER);
const OC_MONEY_PLAIN = ocMoneyPattern(OC_NUMBER.split('|')[1]);

function ocToUsd(amount, currency) {
  const rate = OC_PER_EUR[currency];
  return rate && amount > 0 ? amount * OC_PER_EUR.USD / rate : null;
}

const OC_HOST_CURRENCY = [
  [/\.ca$/, 'CAD'], [/\.com\.au$/, 'AUD'], [/\.co\.nz$/, 'NZD'], [/\.com\.hk$|\.hk$/, 'HKD'], [/\.sg$/, 'SGD'], [/\.com\.mx$|\.mx$/, 'MXN'],
  [/\.se$/, 'SEK'], [/\.no$/, 'NOK'], [/\.dk$/, 'DKK'], [/\.is$/, 'ISK'], [/\.jp$/, 'JPY'], [/\.cn$/, 'CNY'],
  [/\.(com\.tw|tw)$/, 'TWD'], [/\.(com\.ar|ar)$/, 'ARS'], [/\.cl$/, 'CLP'], [/\.com\.co$/, 'COP']
];
const OC_LANG_CURRENCY = { sv: 'SEK', nb: 'NOK', nn: 'NOK', no: 'NOK', da: 'DKK', is: 'ISK', ja: 'JPY', zh: 'CNY' };

// "$" by the page's language and country, for shops on .com addresses. Spanish without a country is
// anyone's guess (Mexico, Argentina, the US ...), so that amount is left alone.
const OC_LOCALE_DOLLAR = {
  'es-mx': 'MXN', 'en-ca': 'CAD', 'fr-ca': 'CAD', 'fr': 'CAD', 'en-au': 'AUD', 'en-nz': 'NZD', 'en-sg': 'SGD', 'en-hk': 'HKD', 'zh-hk': 'HKD',
  'es-us': 'USD', 'es-pr': 'USD', 'es-ec': 'USD', 'es-sv': 'USD', 'es': null
};

// The currency the page says it sells in, if it says. Kept for a second, since a scan asks many times.
let ocHint = { at: 0, currency: null };
function ocPageCurrency() {
  if (Date.now() - ocHint.at < 1000) return ocHint.currency;
  let currency = null;
  const tag = document.querySelector('meta[property$="price:currency"], meta[itemprop="priceCurrency"], [itemprop="priceCurrency"][content]');
  if (tag) currency = tag.getAttribute('content');
  if (!currency) {
    for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
      const m = /"priceCurrency"\s*:\s*"([A-Z]{3})"/.exec(el.textContent);
      if (m) { currency = m[1]; break; }
    }
  }
  if (!currency) currency = (OC_HOST_CURRENCY.find(([re]) => re.test(location.hostname)) || [])[1] || null;
  ocHint = { at: Date.now(), currency: currency && currency.toUpperCase() };
  return ocHint.currency;
}

const OC_SHARED = {
  '$': ['USD', 'CAD', 'AUD', 'NZD', 'HKD', 'SGD', 'MXN', ...OC_NO_RATE.filter((c) => /^(TWD|ARS|CLP|COP|JMD|TTD|BBD|BZD|FJD|DOP|UYU)$/.test(c))],
  '¥': ['JPY', 'CNY'],
  'k': ['SEK', 'NOK', 'DKK', 'ISK']
};
function ocResolveSymbol(symbol) {
  const kind = symbol === '￥' ? '¥' : /^k/i.test(symbol) ? 'k' : symbol;
  const options = OC_SHARED[kind];
  const page = ocPageCurrency();
  if (options.includes(page)) return page;
  const lang = OC_LANG_CURRENCY[(document.documentElement.lang || '').slice(0, 2).toLowerCase()];
  if (options.includes(lang)) return lang;
  if (kind === '$') {
    const locale = (document.documentElement.lang || '').toLowerCase().replace('_', '-');
    for (const key of [locale, locale.slice(0, 2)]) if (key in OC_LOCALE_DOLLAR) return OC_LOCALE_DOLLAR[key];
  }
  return kind === '$' ? 'USD' : kind === '¥' ? 'JPY' : null;
}

function ocNumber(text, currency) {
  let s = text.replace(/[ '’]/g, '');
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma >= 0 || dot >= 0) {
    const mark = comma >= 0 ? ',' : '.';
    const parts = s.split(mark);
    const last = parts[parts.length - 1];
    if (parts.length > 2 || last.length === 3) {
      // "$24.993 items" is a price running into the next word, not twenty-four thousand
      if (mark === '.' && !OC_DOT_GROUPS.has(currency)) return NaN;
      s = parts.join('');
    } else {
      s = parts.join('.');
    }
  }
  return parseFloat(s);
}

// First amount with a currency in the text: { amount, currency, usd, shared, start, end }, or null.
// shared: the symbol is used by several currencies, so the currency is a best guess.
function ocParseMoney(text) {
  text = text || '';
  for (const pattern of [OC_MONEY_SPACED, OC_MONEY_PLAIN]) {
    pattern.lastIndex = 0;
    for (let m; (m = pattern.exec(text));) {
      const code = m[1] || m[5];
      const symbol = m[2] || m[4];
      if (!code && !symbol) continue;
      const shared = !code && OC_SYMBOLS[symbol] === '?';
      const currency = code || (shared ? ocResolveSymbol(symbol) : OC_SYMBOLS[symbol]);
      // "2 240 €" is a grouped number; "Qty 2 240.00" before a dollar or pound sign is not
      if (/ /.test(m[3]) && !OC_SPACE_GROUPS.has(currency)) break;
      const amount = ocNumber(m[3], currency);
      const usd = ocToUsd(amount, currency);
      if (!usd || usd >= 10000000) return null;
      return { amount, currency, usd, shared, start: m.index, end: m.index + m[0].length };
    }
  }
  return null;
}

const OC_CODE_NEAR = new RegExp(OC_CODE);
// Same, for an element. Shops often put the currency code in its own element beside the amount.
function ocMoneyIn(el, text) {
  const money = ocParseMoney(text);
  if (!money || !money.shared || !el.parentElement) return money;
  const row = ocText(el.parentElement);
  const code = row.length <= 160 && OC_CODE_NEAR.exec(row);
  if (!code) return money;
  const usd = ocToUsd(money.amount, code[0]);
  return usd ? { ...money, currency: code[0], usd, shared: false } : null;
}

function ocFormatMoney(amount, currency, whole) {
  const options = { style: 'currency', currency };
  if (whole || amount >= 100) options.maximumFractionDigits = 0;
  return amount.toLocaleString(ocLocale, options);
}

// --- Your own currency: what settings, the minimum and the popup's "≈" line are shown in ---
const OC_COUNTRY_CURRENCY = {
  JP: 'JPY', CZ: 'CZK', DK: 'DKK', GB: 'GBP', HU: 'HUF', PL: 'PLN', RO: 'RON', SE: 'SEK', CH: 'CHF', LI: 'CHF', IS: 'ISK', NO: 'NOK', TR: 'TRY',
  AU: 'AUD', BR: 'BRL', CA: 'CAD', CN: 'CNY', HK: 'HKD', ID: 'IDR', IL: 'ILS', IN: 'INR', KR: 'KRW', MX: 'MXN', MY: 'MYR', NZ: 'NZD', PH: 'PHP',
  SG: 'SGD', TH: 'THB', ZA: 'ZAR'
};
for (const country of 'AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ')) OC_COUNTRY_CURRENCY[country] = 'EUR';

// By the browser's language and country; US dollars where there is no rate
const OC_AUTO_CURRENCY = (() => {
  try { return OC_COUNTRY_CURRENCY[new Intl.Locale(navigator.language).maximize().region] || 'USD'; } catch (e) { return 'USD'; }
})();
let ocCurrency = OC_AUTO_CURRENCY;
const ocUseCurrency = (picked) => { ocCurrency = OC_PER_EUR[picked] ? picked : OC_AUTO_CURRENCY; };
const ocCurrencyReady = chrome.storage.local.get('currency').then(({ currency }) => ocUseCurrency(currency), () => {});
chrome.storage.onChanged.addListener((changes) => { if (changes.currency) ocUseCurrency(changes.currency.newValue); });

const ocFromUsd = (usd) => usd * OC_PER_EUR[ocCurrency] / OC_PER_EUR.USD;
const ocShowUsd = (usd, whole) => ocFormatMoney(ocFromUsd(usd), ocCurrency, whole);

// A typed price is kept in the currency it was typed in, so it always reads back the same. Without a currency it's in
// US dollars. In another currency than yours it's converted and rounded, since comparison prices are ballparks.
function ocOwnPrice(price, currency) {
  if ((currency || 'USD') === ocCurrency || !(price > 0)) return price;
  return Number(ocFromUsd(ocToUsd(price, currency || 'USD')).toPrecision(2));
}

// The smallest purchase to ask about, in your currency: what you typed, or about 20 US dollars as a round number
function ocMinimum({ minAmount, minCurrency }) {
  if (typeof minAmount === 'number' && minAmount >= 0) return ocOwnPrice(minAmount, minCurrency);
  return ocCurrency === 'USD' ? 20 : Number(ocFromUsd(20).toPrecision(1));
}
