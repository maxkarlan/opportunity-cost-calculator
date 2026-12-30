// Runs in the page's MAIN world (declared in manifest) so it can wrap the wallet provider.
// Asks the isolated content script to show the egg popup before any ETH-spending transaction.
(function () {
  if (window.__eggInterceptorInstalled) return;
  window.__eggInterceptorInstalled = true;

  const TX_METHODS = new Set(['eth_sendTransaction']);
  // Chains whose own coin is ETH. On any other chain (Polygon, BNB, testnets) the amount
  // isn't ETH, so pricing it as ETH would be wildly wrong.
  const ETH_CHAINS = new Set([
    1, 10, 130, 288, 324, 480, 1101, 1868, 2741, 8453, 34443, 42161, 42170, 57073, 59144, 81457, 167000, 534352, 7777777
  ]);

  const pending = new Map();
  let nextId = 1;

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.type !== 'EGG_TX_DECISION') return;
    const resolve = pending.get(event.data.id);
    if (resolve) {
      pending.delete(event.data.id);
      resolve(event.data.decision);
    }
  });

  function weiToEth(value) {
    try {
      const wei = BigInt(value);
      // Keep 6 decimal places of precision without float overflow on large values
      return Number(wei / 1000000000000n) / 1e6;
    } catch (e) {
      return 0;
    }
  }

  // Resolves to true only when the wallet says it is on a chain that uses real ETH
  async function sendsRealEth(request) {
    try {
      const chainId = await Promise.race([
        request({ method: 'eth_chainId' }),
        new Promise((resolve) => setTimeout(resolve, 2000, null))
      ]);
      return ETH_CHAINS.has(Number(chainId));
    } catch (e) {
      return false;
    }
  }

  function askUser(ethAmount, isEth) {
    const id = `egg-${Date.now()}-${nextId++}`;
    return new Promise((resolve) => {
      pending.set(id, (decision) => resolve({ id, decision }));
      window.postMessage({ type: 'EGG_TX_REQUEST', id, ethAmount, isEth }, window.location.origin === 'null' ? '*' : window.location.origin);
    });
  }

  function wrapProvider(provider) {
    if (!provider || typeof provider.request !== 'function' || provider.__eggWrapped) return;
    const originalRequest = provider.request.bind(provider);

    const interceptedRequest = async function (args) {
      if (args && TX_METHODS.has(args.method)) {
        const tx = Array.isArray(args.params) ? args.params[0] : null;
        const ethAmount = tx && tx.value ? weiToEth(tx.value) : 0;
        if (ethAmount > 0) {
          const { id, decision } = await askUser(ethAmount, await sendsRealEth(originalRequest));
          if (decision !== 'continue') {
            const err = new Error('User rejected the request (opportunity cost).');
            err.code = 4001; // EIP-1193 userRejectedRequest
            throw err;
          }
          const result = await originalRequest(args);
          // The wallet accepted it: let the content script add it to the 30-day tally
          window.postMessage({ type: 'EGG_TX_SENT', id }, '*');
          return result;
        }
      }
      return originalRequest(args);
    };

    try {
      Object.defineProperty(provider, 'request', { value: interceptedRequest, configurable: true, writable: true });
    } catch (e) {
      try { provider.request = interceptedRequest; } catch (e2) { return; }
    }
    try { Object.defineProperty(provider, '__eggWrapped', { value: true }); } catch (e) { /* frozen provider */ }
  }

  // EIP-6963: modern dapps discover wallets through announced providers, not window.ethereum
  window.addEventListener('eip6963:announceProvider', (event) => {
    if (event.detail && event.detail.provider) wrapProvider(event.detail.provider);
  });

  function tryWindowEthereum() {
    if (window.ethereum) {
      wrapProvider(window.ethereum);
      if (Array.isArray(window.ethereum.providers)) window.ethereum.providers.forEach(wrapProvider);
      return true;
    }
    return false;
  }

  window.addEventListener('ethereum#initialized', tryWindowEthereum, { once: true });

  // Poll briefly for late-injected wallets, then stop (pages without a wallet pay nothing after 10s)
  let tries = 0;
  const timer = setInterval(() => {
    tryWindowEthereum();
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    if (++tries >= 20) clearInterval(timer);
  }, 500);
  tryWindowEthereum();
  window.dispatchEvent(new Event('eip6963:requestProvider'));
})();
