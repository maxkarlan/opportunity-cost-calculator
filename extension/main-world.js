// Runs in the page's MAIN world. Wraps the browser payment-sheet entry points so the content
// script can show the comparison popup first. Each of these carries the exact total.
//   - Payment Request API (PaymentRequest.show): used by many "express pay" buttons
//   - Google Pay (PaymentsClient.loadPaymentData)
//   - Apple Pay on the web (ApplePaySession.begin)
(function () {
  if (window.__oppCostInstalled) return;
  window.__oppCostInstalled = true;

  const pending = new Map();
  let nextId = 1;

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.type !== 'OPP_COST_DECISION') return;
    const resolve = pending.get(event.data.id);
    if (resolve) {
      pending.delete(event.data.id);
      resolve(event.data.decision);
    }
  });

  // Resolves to 'continue' or 'cancel'. Fails open: anything unexpected lets the purchase through.
  function ask(amount, currency, via) {
    const value = Number(amount);
    if (!(value > 0)) return Promise.resolve('continue');
    const id = `oc-${Date.now()}-${nextId++}`;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      window.postMessage({ type: 'OPP_COST_REQUEST', id, amount: value, currency: String(currency || 'USD').toUpperCase(), via }, '*');
      // If no content script answers (e.g. extension reloaded), don't strand the purchase
      setTimeout(() => { if (pending.has(id)) { pending.delete(id); resolve('continue'); } }, 120000);
    });
  }

  function abortError() {
    try { return new DOMException('Payment cancelled (opportunity cost).', 'AbortError'); }
    catch (e) { const err = new Error('Payment cancelled (opportunity cost).'); err.name = 'AbortError'; return err; }
  }

  // --- Payment Request API ---
  if (typeof window.PaymentRequest === 'function') {
    const details = new WeakMap();
    const Original = window.PaymentRequest;
    const Wrapped = new Proxy(Original, {
      construct(target, args, newTarget) {
        const request = Reflect.construct(target, args, newTarget);
        try { details.set(request, args[1]); } catch (e) { /* ignore */ }
        return request;
      }
    });
    const originalShow = Original.prototype.show;
    Original.prototype.show = function (...args) {
      const total = details.get(this) && details.get(this).total && details.get(this).total.amount;
      if (!total) return originalShow.apply(this, args);
      return ask(total.value, total.currency, 'payment-request').then((decision) => {
        if (decision !== 'continue') throw abortError();
        return originalShow.apply(this, args);
      });
    };
    try { window.PaymentRequest = Wrapped; } catch (e) { /* read-only: totals unavailable, show() passes through */ }
  }

  // --- Google Pay and Apple Pay are defined by scripts the page loads later, so poll briefly ---
  function wrapGooglePay() {
    const Client = window.google && window.google.payments && window.google.payments.api && window.google.payments.api.PaymentsClient;
    if (!Client || Client.prototype.__oppCostWrapped) return;
    const original = Client.prototype.loadPaymentData;
    if (typeof original !== 'function') return;
    Client.prototype.loadPaymentData = function (request, ...rest) {
      const info = request && request.transactionInfo;
      if (!info || !info.totalPrice) return original.call(this, request, ...rest);
      return ask(info.totalPrice, info.currencyCode, 'google-pay').then((decision) => {
        if (decision !== 'continue') {
          const err = new Error('User closed the Payment Request UI.');
          err.statusCode = 'CANCELED'; // what Google Pay itself reports on dismissal
          throw err;
        }
        return original.call(this, request, ...rest);
      });
    };
    Client.prototype.__oppCostWrapped = true;
  }

  function wrapApplePay() {
    const Original = window.ApplePaySession;
    if (typeof Original !== 'function' || Original.__oppCostWrapped) return;
    const requests = new WeakMap();
    const originalBegin = Original.prototype.begin;
    if (typeof originalBegin !== 'function') return;
    Original.prototype.begin = function (...args) {
      const total = requests.get(this) && requests.get(this).total;
      if (!total || !total.amount) return originalBegin.apply(this, args);
      const session = this;
      ask(total.amount, requests.get(this).currencyCode, 'apple-pay').then((decision) => {
        if (decision === 'continue') originalBegin.apply(session, args);
        else if (typeof session.oncancel === 'function') session.oncancel(new Event('cancel'));
      });
    };
    const Wrapped = new Proxy(Original, {
      construct(target, args, newTarget) {
        const session = Reflect.construct(target, args, newTarget);
        try { requests.set(session, args[1]); } catch (e) { /* ignore */ }
        return session;
      }
    });
    Wrapped.__oppCostWrapped = true;
    try { window.ApplePaySession = Wrapped; } catch (e) { /* read-only */ }
  }

  let tries = 0;
  const timer = setInterval(() => {
    try { wrapGooglePay(); wrapApplePay(); } catch (e) { /* never break the page */ }
    if (++tries >= 60) clearInterval(timer); // 30s, then stop
  }, 500);
})();
