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
    console.warn('🥚 Could not update ETH price:', error);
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
