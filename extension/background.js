// Background service worker: first-run page, ETH/USD price on demand, and the relay between frames.
const PRICE_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd';
const STALE_MS = 10 * 60 * 1000;           // reuse a price this fresh without asking again
const MAX_AGE_MS = 24 * 60 * 60 * 1000;    // never use a price older than this
const FETCH_TIMEOUT_MS = 4000;

// The price is only fetched when you are about to send ETH, never on a schedule.
async function getEthPrice() {
  const { ethPrice, ethPriceUpdatedAt = 0 } = await chrome.storage.local.get(['ethPrice', 'ethPriceUpdatedAt']);
  const age = Date.now() - ethPriceUpdatedAt;
  if (ethPrice && age < STALE_MS) return ethPrice;
  try {
    const response = await fetch(PRICE_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const fresh = data && data.ethereum && data.ethereum.usd;
    if (typeof fresh === 'number' && fresh > 0) {
      await chrome.storage.local.set({ ethPrice: fresh, ethPriceUpdatedAt: Date.now() });
      return fresh;
    }
  } catch (error) {
    console.warn('Could not update ETH price:', error);
  }
  return ethPrice && age < MAX_AGE_MS ? ethPrice : null;
}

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

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request && request.action === 'getEthPrice') {
    getEthPrice().then((ethPrice) => sendResponse({ ethPrice }), () => sendResponse({ ethPrice: null }));
    return true; // async response
  }
  return false;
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
