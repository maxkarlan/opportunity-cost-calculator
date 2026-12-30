// Toolbar popup: edit which comparison items are used and their prices.
ocTranslatePage();
const list = document.getElementById('items');
const statusEl = document.getElementById('status');

const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 2 });
// Reads "1,200.50" or "1.200,50", whichever way the browser's language writes numbers
function readNumber(text) {
  const decimal = (1.5).toLocaleString().replace(/\d/g, '') || '.';
  let s = text.replace(/[^\d.,]/g, '');
  const other = decimal === ',' ? '.' : ',';
  // A lone "0.5" typed where the decimal mark is a comma still means a half
  if (!s.includes(decimal) && /^\d*[.,]\d{1,2}$/.test(s)) s = s.replace(other, decimal);
  return parseFloat(s.split(other).join('').replace(decimal, '.'));
}

async function load() {
  const { itemOverrides = {} } = await chrome.storage.local.get('itemOverrides');
  render(itemOverrides);
}

function flash(msg) {
  statusEl.textContent = msg;
  statusEl.classList.add('show');
  clearTimeout(flash.t);
  flash.t = setTimeout(() => statusEl.classList.remove('show'), 1200);
}

async function save(id, patch) {
  const { itemOverrides = {} } = await chrome.storage.local.get('itemOverrides');
  itemOverrides[id] = { ...(itemOverrides[id] || {}), ...patch };
  await chrome.storage.local.set({ itemOverrides });
  flash(ocMsg('p_saved'));
}

function render(overrides) {
  list.textContent = '';
  const ordered = EGG_CATEGORIES.flatMap((cat) => EGG_DEFAULT_ITEMS.filter((i) => i.cat === cat.id).sort((a, b) => a.price - b.price));
  let lastCat = null;
  for (const item of ordered) {
    if (item.cat !== lastCat) {
      lastCat = item.cat;
      const header = document.createElement('div');
      header.className = 'cat';
      header.textContent = ocMsg(`c_${item.cat}`);
      list.appendChild(header);
    }
    const o = overrides[item.id] || {};
    const enabled = o.enabled !== false;
    const row = document.createElement('label');
    row.className = 'item' + (enabled ? '' : ' off');

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = enabled;
    cb.addEventListener('change', () => {
      row.classList.toggle('off', !cb.checked);
      save(item.id, { enabled: cb.checked });
    });

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = eggName(item);

    const price = document.createElement('span');
    price.className = 'price';
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.value = fmt(o.price > 0 ? o.price : item.price);
    input.setAttribute('aria-label', ocMsg('p_priceof', eggName(item)));
    input.addEventListener('change', () => {
      const v = readNumber(input.value);
      if (v > 0) { input.value = fmt(v); save(item.id, { price: v }); }
      else { input.value = fmt(item.price); flash(ocMsg('p_badprice')); }
    });
    price.append('$', input);

    row.append(cb, name, price);
    list.appendChild(row);
  }
}

document.getElementById('reset').addEventListener('click', async () => {
  await chrome.storage.local.remove('itemOverrides');
  await load();
  flash(ocMsg('p_saved'));
});

load();

// Minimum purchase amount and the 30-day total
const minInput = document.getElementById('min');
chrome.storage.local.get(['minAmount', 'spendLog', 'sentLog'], ({ minAmount, spendLog = [], sentLog = [] }) => {
  spendLog = [...spendLog, ...sentLog];
  minInput.value = fmt(typeof minAmount === 'number' ? minAmount : 20);
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = spendLog.filter((e) => e.t > cutoff);
  const total = recent.reduce((sum, e) => sum + e.usd, 0);
  document.getElementById('spent').textContent = recent.length
    ? ocMsg('p_spent', total.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }), recent.length)
    : ocMsg('p_none');
});
minInput.addEventListener('change', async () => {
  const v = readNumber(minInput.value);
  if (v >= 0) { minInput.value = fmt(v); await chrome.storage.local.set({ minAmount: v }); flash(ocMsg('p_saved')); }
  else { minInput.value = 20; flash(ocMsg('p_badamount')); }
});

// Test mode
const testBox = document.getElementById('test');
chrome.storage.local.get(['testMode'], ({ testMode }) => { testBox.checked = testMode === true; });
testBox.addEventListener('change', async () => {
  await chrome.storage.local.set({ testMode: testBox.checked });
  flash(ocMsg('p_saved'));
});

// On/off switch. Off until the first-run page has been agreed to.
const onBox = document.getElementById('on');
chrome.storage.local.get(['enabled', 'consented'], ({ enabled, consented }) => {
  onBox.checked = consented === true && enabled !== false;
  onBox.disabled = consented !== true;
  document.getElementById('setup').hidden = consented === true;
});
onBox.addEventListener('change', async () => {
  await chrome.storage.local.set({ enabled: onBox.checked });
  flash(ocMsg('p_saved'));
});
document.getElementById('open-setup').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});
