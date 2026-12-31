// ETH/USD price on demand. Loaded by background.js. Left out of the Chrome Web Store build.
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

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request && request.action === 'getEthPrice') {
    getEthPrice().then((ethPrice) => sendResponse({ ethPrice }), () => sendResponse({ ethPrice: null }));
    return true; // async response
  }
  return false;
});
