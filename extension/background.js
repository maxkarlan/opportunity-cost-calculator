// Background service worker: keeps a cached ETH/USD price in storage.
const PRICE_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd';
const STALE_MS = 10 * 60 * 1000;

async function updateEthPrice() {
  try {
    const response = await fetch(PRICE_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const ethPrice = data && data.ethereum && data.ethereum.usd;
    if (typeof ethPrice === 'number' && ethPrice > 0) {
      await chrome.storage.local.set({ ethPrice, ethPriceUpdatedAt: Date.now() });
      return ethPrice;
    }
  } catch (error) {
    console.warn('Could not update ETH price:', error);
  }
  const { ethPrice } = await chrome.storage.local.get('ethPrice');
  return ethPrice || null;
}

function setup() {
  chrome.alarms.create('updateEthPrice', { periodInMinutes: 5 });
  updateEthPrice();
}

chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'updateEthPrice') updateEthPrice();
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request && request.action === 'getEthPrice') {
    (async () => {
      const { ethPrice, ethPriceUpdatedAt } = await chrome.storage.local.get(['ethPrice', 'ethPriceUpdatedAt']);
      if (ethPrice && Date.now() - (ethPriceUpdatedAt || 0) < STALE_MS) {
        sendResponse({ ethPrice });
      } else {
        sendResponse({ ethPrice: await updateEthPrice() });
      }
    })();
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
