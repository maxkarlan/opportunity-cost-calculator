// First-run page: the extension does nothing until "Agree and turn on" is pressed.
const result = document.getElementById('result');
document.getElementById('agree').addEventListener('click', async () => {
  await chrome.storage.local.set({ consented: true, enabled: true });
  result.textContent = "It's on. You can close this tab. Settings are under the toolbar icon.";
});
document.getElementById('decline').addEventListener('click', async () => {
  await chrome.storage.local.set({ consented: false });
  result.textContent = "It's off and won't look at any page. To turn it on later, click the toolbar icon.";
});
