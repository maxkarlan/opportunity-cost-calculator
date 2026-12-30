// Toolbar popup: edit which comparison items are used and their prices.
const list = document.getElementById('items');
const statusEl = document.getElementById('status');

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
  flash('Saved');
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
      header.textContent = EGG_CATEGORIES.find((c) => c.id === item.cat).label;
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
    name.textContent = item.one.charAt(0).toUpperCase() + item.one.slice(1);

    const price = document.createElement('span');
    price.className = 'price';
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 2 });
    input.value = fmt(o.price > 0 ? o.price : item.price);
    input.setAttribute('aria-label', `Price of ${item.one} in USD`);
    input.addEventListener('change', () => {
      const v = parseFloat(input.value.replace(/[^0-9.]/g, ''));
      if (v > 0) { input.value = fmt(v); save(item.id, { price: v }); }
      else { input.value = fmt(item.price); flash('Price must be above 0'); }
    });
    price.append('$', input);

    row.append(cb, name, price);
    list.appendChild(row);
  }
}

document.getElementById('reset').addEventListener('click', async () => {
  await chrome.storage.local.remove('itemOverrides');
  await load();
  flash('Reset');
});

load();

// Minimum purchase amount and the 30-day total
const minInput = document.getElementById('min');
chrome.storage.local.get(['minAmount', 'spendLog', 'sentLog'], ({ minAmount, spendLog = [], sentLog = [] }) => {
  spendLog = [...spendLog, ...sentLog];
  minInput.value = typeof minAmount === 'number' ? minAmount : 20;
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = spendLog.filter((e) => e.t > cutoff);
  const total = recent.reduce((sum, e) => sum + e.usd, 0);
  document.getElementById('spent').textContent = recent.length
    ? `Last 30 days: ${total.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} across ${recent.length} time${recent.length === 1 ? '' : 's'} you held to pay or send.`
    : 'Nothing held through yet.';
});
minInput.addEventListener('change', async () => {
  const v = parseFloat(minInput.value.replace(/[^0-9.]/g, ''));
  if (v >= 0) { minInput.value = v; await chrome.storage.local.set({ minAmount: v }); flash('Saved'); }
  else { minInput.value = 20; flash('Enter a dollar amount'); }
});

// Test mode
const testBox = document.getElementById('test');
chrome.storage.local.get(['testMode'], ({ testMode }) => { testBox.checked = testMode === true; });
testBox.addEventListener('change', async () => {
  await chrome.storage.local.set({ testMode: testBox.checked });
  flash(testBox.checked ? 'Test mode on' : 'Test mode off');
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
  flash(onBox.checked ? 'On' : 'Off');
});
document.getElementById('open-setup').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});
