// Builds the Chrome Web Store version: the extension without anything to do with crypto.
// Usage: node store/build.js   (writes dist/store/ and dist/opp-cost-store-v<version>.zip)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const src = path.join(root, 'extension');
const out = path.join(root, 'dist', 'store');
const LEAVE_OUT = ['inject.js', 'eth.js', 'eth-background.js', 'README.md'];

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true, filter: (from) => !LEAVE_OUT.includes(path.relative(src, from)) });

const edit = (file, change) => {
  const full = path.join(out, file);
  fs.writeFileSync(full, change(fs.readFileSync(full, 'utf8')));
};
for (const file of ['popup.html', 'welcome.html']) {
  edit(file, (text) => text.replace(/<!-- eth-only -->[\s\S]*?<!-- \/eth-only -->/g, ''));
}
edit('background.js', (text) => text.replace(/^.*\/\/ eth-only\n/gm, ''));
edit('manifest.json', (text) => {
  const manifest = JSON.parse(text);
  delete manifest.host_permissions;
  manifest.description = 'Before you pay for something online, shows what else that money buys, in units small enough to feel';
  manifest.content_scripts = manifest.content_scripts
    .map((entry) => ({ ...entry, js: entry.js.filter((file) => !LEAVE_OUT.includes(file)) }))
    .filter((entry) => entry.js.length);
  return JSON.stringify(manifest, null, 2) + '\n';
});

// Stop if any crypto wording or code slipped through
const leftovers = [];
for (const file of fs.readdirSync(out)) {
  if (!/\.(js|html|json)$/.test(file)) continue;
  fs.readFileSync(path.join(out, file), 'utf8').split('\n').forEach((line, i) => {
    if (/\beth\b|eth-|ethereum|wallet|crypto|coingecko|blockchain/i.test(line)) leftovers.push(`${file}:${i + 1}: ${line.trim()}`);
  });
}
if (leftovers.length) {
  console.error('Crypto references left in the store build:\n' + leftovers.join('\n'));
  process.exit(1);
}

const { version } = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
const zip = path.join(root, 'dist', `opp-cost-store-v${version}.zip`);
fs.rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.'], { cwd: out });
console.log(zip);
