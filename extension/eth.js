// ETH transactions. Runs after content.js and uses its popup. Left out of the Chrome Web Store build.
function ethCtx(usd, ethAmount, priceIsLive) {
  const eth = ethAmount.toLocaleString(undefined, { maximumFractionDigits: 6 });
  return { spendLabel: `Sending ${eth} ETH${priceIsLive ? '' : ' (price is a guess)'}`, amount: `About ${usdText(usd)}`, sendLabel: 'Hold to send', keepLabel: 'Keep my ETH', credit: priceIsLive ? 'ETH price powered by CoinGecko' : '' };
}

// ETH transactions reported by inject.js
const FALLBACK_ETH_PRICE = 3000;
const approvedEth = new Map(); // request id -> usd, for transactions you held to send

function getEthPrice() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'getEthPrice' }, (response) => {
      void chrome.runtime.lastError;
      const live = response && response.ethPrice;
      resolve({ ethPrice: live || FALLBACK_ETH_PRICE, priceIsLive: !!live });
    });
  });
}

window.addEventListener('message', async (event) => {
  if (event.source !== window || !event.data) return;
  if (event.data.type === 'EGG_TX_SENT' && approvedEth.has(event.data.id)) {
    recordSpend(approvedEth.get(event.data.id)); // the wallet accepted it
    approvedEth.delete(event.data.id);
    return;
  }
  if (event.data.type !== 'EGG_TX_REQUEST') return;
  const { id, ethAmount, isEth } = event.data;
  if (typeof id !== 'string' || !(ethAmount > 0)) return;
  let decision = 'continue';
  try {
    await settingsReady;
    if (isOn() && isEth) {
      const { ethPrice, priceIsLive } = await getEthPrice();
      const usd = ethAmount * ethPrice;
      decision = await gate(usd, ethCtx(usd, ethAmount, priceIsLive));
      if (decision === 'continue') approvedEth.set(id, usd);
    } else if (testMode) {
      toast('Test mode: this wallet is on a network that does not use ETH, so no popup. Transaction blocked.');
      decision = 'cancel';
    }
  } catch (e) {
    console.warn('Opportunity cost popup failed, letting the transaction through:', e);
  }
  window.postMessage({ type: 'EGG_TX_DECISION', id, decision }, '*');
});
