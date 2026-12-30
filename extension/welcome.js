// First-run page: the extension does nothing until "Agree and turn on" is pressed.
ocTranslatePage();
const result = document.getElementById('result');
document.getElementById('agree').addEventListener('click', async () => {
  await chrome.storage.local.set({ consented: true, enabled: true });
  result.textContent = ocMsg('w_done');
});
document.getElementById('decline').addEventListener('click', async () => {
  await chrome.storage.local.set({ consented: false });
  result.textContent = ocMsg('w_notnow');
});
