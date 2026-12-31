// First-run page: the extension does nothing until "Agree and turn on" is pressed.
ocTranslatePage();
ocReady.then(() => {
ocTranslatePage();
// A small sample of the popup
const sample = (label, text) => {
  const box = document.createElement('div');
  const p = document.createElement('p');
  p.textContent = label;
  const strong = document.createElement('strong');
  strong.textContent = text;
  box.append(p, strong);
  return box;
};
document.querySelector('.demo').append(
  sample(ocMsg('order', 'shop.example'), '$1,500'),
  sample(ocMsg('same'), eggText({ item: EGG_DEFAULT_ITEMS.find((item) => item.id === 'london'), count: 5 }))
);
});
const result = document.getElementById('result');
document.getElementById('agree').addEventListener('click', async () => {
  await chrome.storage.local.set({ consented: true, enabled: true });
  result.textContent = ocMsg('w_done');
});
document.getElementById('decline').addEventListener('click', async () => {
  await chrome.storage.local.set({ consented: false });
  result.textContent = ocMsg('w_notnow');
});
