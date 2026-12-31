// Text from _locales/, in the browser's language or the one picked in settings. Languages without a folder there get English.
// Chrome only ever serves the browser's language, so picking another one saves a copy of its text for the content scripts.
const OC_LANGUAGES = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', pt_BR: 'Português (Brasil)', nl: 'Nederlands', ja: '日本語' };
let ocLanguage = null; // picked in settings: a key of OC_LANGUAGES, or null for the browser's
let ocMessages = null; // that language's text, by key

function ocMsg(key, ...values) {
  if (ocMessages) return (ocMessages[key] || '').replace(/\$(\$|\d)/g, (_, n) => (n === '$' ? '$' : String(values[n - 1] ?? '')));
  try { return chrome.i18n.getMessage(key, values.map(String)); } catch (e) { return ''; } // extension was reloaded
}
let OC_LANG = 'en';
let ocLocale; // for numbers and dates; undefined is the browser's own

function ocUseLanguage(language, messages) {
  ocLanguage = messages && OC_LANGUAGES[language] ? language : null;
  ocMessages = ocLanguage ? messages : null;
  OC_LANG = ocMsg('lang') || 'en';
  // Picking the language the browser already has keeps its regional number format
  ocLocale = ocLanguage && !navigator.language.startsWith(OC_LANG.slice(0, 2)) ? OC_LANG : undefined;
}
ocUseLanguage(null);

// Extension pages and the background worker only. null goes back to the browser's language.
async function ocPickLanguage(language) {
  let messages = null;
  if (OC_LANGUAGES[language]) {
    const read = async (folder) => {
      const file = await (await fetch(chrome.runtime.getURL(`_locales/${folder}/messages.json`))).json();
      return Object.fromEntries(Object.entries(file).map(([key, { message }]) => [key, message]));
    };
    messages = { ...await read('en'), ...await read(language) };
  }
  await chrome.storage.local.set({ language: messages ? language : null, languageText: messages });
  ocUseLanguage(language, messages);
}

const ocReady = chrome.storage.local.get(['language', 'languageText']).then((s) => ocUseLanguage(s.language, s.languageText), () => {});
chrome.storage.onChanged.addListener((changes) => {
  if (changes.languageText) ocUseLanguage((changes.language || { newValue: ocLanguage }).newValue, changes.languageText.newValue);
});

// Extension pages: <p data-i18n="key"> gets that message; the English in the HTML is the fallback.
function ocTranslatePage() {
  document.documentElement.lang = OC_LANG;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = ocMsg(el.dataset.i18n) || el.textContent;
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', ocMsg(el.dataset.i18nLabel) || el.getAttribute('aria-label'));
}
