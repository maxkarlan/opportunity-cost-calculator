// Background service worker: first-run page, and the relay between frames.
importScripts('eth-background.js'); // eth-only

importScripts('i18n.js');

// Nothing runs until you agree on the first-run page. People updating from a version
// without that page see it once too.
chrome.runtime.onInstalled.addListener(async () => {
  const { consented } = await chrome.storage.local.get('consented');
  // Earlier versions kept a list of what you spent. Nothing uses it any more, so delete it.
  await chrome.storage.local.remove(['spendLog', 'sentLog']);
  // The saved copy of a picked language may be from the previous version
  await ocReady;
  if (ocLanguage) await ocPickLanguage(ocLanguage);
  if (consented !== true) chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});

// Relays between frames: a checkout inside a small embedded frame asks the tab's top page
// to show the popup (or a test-mode note), because the frame itself has no room for it.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !sender.tab) return false;
  if (message.type === 'oc-show') {
    chrome.tabs.sendMessage(sender.tab.id, { type: 'oc-show-top', purchase: message.purchase }, { frameId: 0 }, (response) => {
      sendResponse(chrome.runtime.lastError || !response ? { decision: 'continue' } : response);
    });
    return true; // async response
  }
  if (message.type === 'oc-toast') {
    chrome.tabs.sendMessage(sender.tab.id, { type: 'oc-toast-top', text: message.text }, { frameId: 0 }, () => void chrome.runtime.lastError);
  }
  return false;
});
