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
  const { itemOverrides = {}, customItems = [] } = await chrome.storage.local.get(['itemOverrides', 'customItems']);
  render(itemOverrides, customItems);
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

function render(overrides, custom) {
  list.textContent = '';
  if (!custom.length) list.append(categoryHeader('mine'), addForm());
  const ordered = EGG_CATEGORIES.flatMap((cat) => eggAllItems(custom).filter((i) => i.cat === cat.id).sort((a, b) => a.price - b.price));
  let lastCat = null;
  for (const item of ordered) {
    if (item.cat !== lastCat) {
      if (lastCat === 'mine') list.appendChild(addForm());
      lastCat = item.cat;
      list.appendChild(categoryHeader(item.cat));
    }
    const o = overrides[item.id] || {};
    const enabled = o.enabled !== false;
    const row = document.createElement('label');
    row.className = 'item' + (enabled ? '' : ' off') + (item.cat === 'give' ? ' giving' : ' everyday');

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
    if (item.cat === 'mine') row.append(removeButton(item));
    list.appendChild(row);
  }
}

function categoryHeader(cat) {
  const header = document.createElement('div');
  header.className = 'cat' + (cat === 'give' ? ' giving' : ' everyday');
  header.textContent = ocMsg(`c_${cat}`);
  return header;
}

function removeButton(item) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'remove';
  button.textContent = '×';
  button.setAttribute('aria-label', ocMsg('p_remove', item.one));
  button.addEventListener('click', async (e) => {
    e.preventDefault(); // it sits in the row's label
    const { itemOverrides = {}, customItems = [] } = await chrome.storage.local.get(['itemOverrides', 'customItems']);
    delete itemOverrides[item.id];
    await chrome.storage.local.set({ itemOverrides, customItems: customItems.filter((i) => i.id !== item.id) });
    await load();
    document.getElementById('add').focus();
  });
  return button;
}

// "Add your own", which opens a small form: a name, how it reads for several (optional), and a price
function addForm() {
  const box = document.createElement('div');
  box.className = 'everyday';
  const open = document.createElement('button');
  open.type = 'button';
  open.id = 'add';
  open.className = 'add';
  open.textContent = ocMsg('p_add');
  const form = document.createElement('form');
  form.id = 'add-form';
  form.hidden = true;
  form.noValidate = true;
  const field = (id, key) => {
    const input = document.createElement('input');
    input.id = id;
    input.type = 'text';
    input.maxLength = 50;
    input.autocomplete = 'off';
    input.placeholder = ocMsg(key);
    input.setAttribute('aria-label', ocMsg(key));
    return input;
  };
  const one = field('add-one', 'p_one');
  const many = field('add-many', 'p_many');
  const price = field('add-price', 'p_newprice');
  price.inputMode = 'decimal';
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = ocMsg('p_save');
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = ocMsg('p_cancel');
  const row = document.createElement('div');
  row.className = 'row';
  row.append(price, cancel, submit);
  form.append(one, many, row);
  open.addEventListener('click', () => { open.hidden = true; form.hidden = false; one.focus(); });
  cancel.addEventListener('click', () => { form.reset(); form.hidden = true; open.hidden = false; open.focus(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = one.value.trim();
    const usd = readNumber(price.value);
    if (!name) { one.focus(); flash(ocMsg('p_badname')); return; }
    if (!(usd > 0)) { price.focus(); flash(ocMsg('p_badprice')); return; }
    submit.disabled = true; // a second press while saving would add it twice
    const { customItems = [] } = await chrome.storage.local.get('customItems');
    customItems.push({ id: `mine${Date.now()}`, one: name, many: many.value.trim(), price: usd });
    await chrome.storage.local.set({ customItems });
    await load();
    document.getElementById('add').focus();
    flash(ocMsg('p_saved'));
  });
  box.append(open, form);
  return box;
}

document.getElementById('reset').addEventListener('click', async () => {
  await chrome.storage.local.remove('itemOverrides');
  await load();
  flash(ocMsg('p_saved'));
});

load();

// Minimum purchase amount
const minInput = document.getElementById('min');
chrome.storage.local.get(['minAmount'], ({ minAmount }) => {
  minInput.value = fmt(typeof minAmount === 'number' ? minAmount : 20);
});
minInput.addEventListener('change', async () => {
  const v = readNumber(minInput.value);
  if (v >= 0) { minInput.value = fmt(v); await chrome.storage.local.set({ minAmount: v }); flash(ocMsg('p_saved')); }
  else { minInput.value = 20; flash(ocMsg('p_badamount')); }
});

// Philanthropy mode: partial mixes giving in. Full shows only giving and none leaves it out, so the items that can't
// come up are hidden here
const modeSelect = document.getElementById('mode');
const showMode = (mode) => { modeSelect.value = mode; for (const m of ['full', 'none']) list.classList.toggle(m, mode === m); };
chrome.storage.local.get(['givingMode'], ({ givingMode }) => showMode(['full', 'none'].includes(givingMode) ? givingMode : 'partial'));
modeSelect.addEventListener('change', async () => {
  showMode(modeSelect.value);
  await chrome.storage.local.set({ givingMode: modeSelect.value });
  flash(ocMsg('p_saved'));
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
