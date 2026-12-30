// Background service worker: first-run page, and the relay between frames.
importScripts('eth-background.js'); // eth-only

// Nothing runs until you agree on the first-run page. People updating from a version
// without that page see it once too.
chrome.runtime.onInstalled.addListener(async () => {
  const { consented, spendLog, sentLog } = await chrome.storage.local.get(['consented', 'spendLog', 'sentLog']);
  // Versions before 2.6 also saved the site name with each spend. It was never used, so drop it.
  const strip = (log) => log.map(({ t, usd }) => ({ t, usd }));
  if (spendLog) await chrome.storage.local.set({ spendLog: strip(spendLog) });
  if (sentLog) await chrome.storage.local.set({ sentLog: strip(sentLog) });
  if (consented !== true) chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});

// Relays between frames: a checkout inside a small embedded frame asks the tab's top page
// to show the popup (or a test-mode note), because the frame itself has no room for it.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !sender.tab) return false;
  if (message.type === 'oc-show') {
    chrome.tabs.sendMessage(sender.tab.id, { type: 'oc-show-top', usd: message.usd, site: message.site }, { frameId: 0 }, (response) => {
      sendResponse(chrome.runtime.lastError || !response ? { decision: 'continue' } : response);
    });
    return true; // async response
  }
  if (message.type === 'oc-toast') {
    chrome.tabs.sendMessage(sender.tab.id, { type: 'oc-toast-top', text: message.text }, { frameId: 0 }, () => void chrome.runtime.lastError);
  }
  return false;
});
