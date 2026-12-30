// Text in the browser's language, from _locales/. Languages without a folder there get English.
function ocMsg(key, ...values) {
  try { return chrome.i18n.getMessage(key, values.map(String)); } catch (e) { return ''; } // extension was reloaded
}
const OC_LANG = ocMsg('lang') || 'en';

// Extension pages: <p data-i18n="key"> gets that message; the English in the HTML is the fallback.
function ocTranslatePage() {
  document.documentElement.lang = OC_LANG;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = ocMsg(el.dataset.i18n) || el.textContent;
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', ocMsg(el.dataset.i18nLabel) || el.getAttribute('aria-label'));
}
