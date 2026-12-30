// Some charities' donation forms can't read an amount from the link. When you arrive from a "give instead" link,
// which ends in #oc-give=<dollars>, this types that amount into the form as a one-time gift. It never submits anything.
(() => {
  const amount = (/^#oc-give=(\d{1,7})$/.exec(location.hash) || [])[1];
  if (!amount) return;

  const type = (input) => {
    // Through the prototype's setter, so forms built with React notice the change
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, amount);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // Each takes the next step towards a filled-in form, and returns true once nothing is left to do
  const forms = {
    'secure.givewell.org': () => {
      const funds = [...document.querySelectorAll('#prettydropdown-designations li')];
      const fund = funds.find((li) => /^top charities fund/i.test(li.textContent.trim()));
      if (!fund) return false;
      if (!fund.classList.contains('selected')) {
        // The first click opens the menu, the second picks from it
        const current = funds.find((li) => li.classList.contains('selected'));
        if (current) current.click();
        fund.click();
        return false;
      }
      const input = document.querySelector(`.group-container.${CSS.escape(fund.dataset.value)} input[id^="fd-other-"]`);
      if (!input || !input.offsetParent) return false;
      if (input.value === amount) return true;
      type(input);
      return false;
    },
    'www.malariaconsortium.org': () => {
      const form = document.querySelector('form.mal_form_donation_widget');
      const other = form && form.querySelector('.mal_pane.single .mal_set_amount[data-id="other"]');
      const input = form && form.querySelector('input[name="amount"]');
      if (!other || !input) return false;
      if (!other.classList.contains('active') || !input.offsetParent) { other.click(); return false; }
      if (input.value === amount) return true;
      type(input);
      return false;
    },
    'donate.poverty-action.org': () => {
      const once = document.querySelector('[data-id="cp-donation-form-one-time"]');
      const input = document.getElementById('other-donation-amount');
      if (!once || !input) return false;
      if (once.getAttribute('aria-current') !== 'true') { once.click(); return false; }
      if (input.value === amount) return true;
      type(input);
      return false;
    }
  };

  const step = forms[location.hostname];
  if (!step) return;

  // The pages reset their forms while loading, so stop only once the amount has stayed put for a while,
  // when it isn't working, or as soon as the donor touches the page
  let tries = 0;
  let steady = 0;
  const stop = () => clearInterval(timer);
  const timer = setInterval(() => {
    steady = document.readyState === 'complete' && step() ? steady + 1 : 0;
    if (steady >= 6 || ++tries >= 60) stop();
  }, 250);
  for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, (e) => { if (e.isTrusted) stop(); }, true);
})();
