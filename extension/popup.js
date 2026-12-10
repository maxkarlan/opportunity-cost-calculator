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
  for (const item of EGG_DEFAULT_ITEMS) {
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
