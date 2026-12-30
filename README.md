# Opportunity Cost Calculator

A Chrome extension (Manifest V3) that steps in right before you spend and tells you what else that money buys, in units small enough to feel: "3 nice dinners for two", not "6,000 eggs".

![The popup over a sample checkout: $1,500, or 5 nights in a London hotel](store/screenshot-1.png)

It covers online checkouts (Amazon, Shopify, Stripe, PayPal, Apple Pay, Google Pay and most pages with a pay button and a dollar total). This version, installed from source, also covers ETH sent from a browser wallet; the Chrome Web Store version leaves that out. See [extension/README.md](extension/README.md) and the [privacy policy](PRIVACY.md).

## Install

1. Clone or download this repository somewhere permanent.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `extension` folder.
4. Agree on the page that opens, then buy something on any site.

## How it works

- A script in the page wraps the wallet provider (`window.ethereum` and any EIP-6963 announced wallets) and pauses every `eth_sendTransaction` that sends ETH, on Ethereum and the layer-2 networks that use ETH. Other coins pass through.
- The extension converts the amount to dollars with the ETH price from CoinGecko (fetched when you're about to send), then picks the item from a ladder (eggs, lattes, dinners, concert tickets, nights in London, flights, rent, cars, houses) that gives a small, easy-to-picture count, with two neighbors as alternatives. It also shows how much you've sent in the last 30 days.
- **Keep my ETH** is the default and rejects the transaction. **Hold to send** has to be pressed and held, and what else the money buys counts down and fades while you hold it.
- Click the toolbar icon to turn comparison items on or off and set your own prices.

Everything runs locally; the only network request is the ETH price.

## Chrome Web Store build

`node store/build.js` writes `dist/store/` and a zip of it, without the crypto parts: `inject.js`, `eth.js`, `eth-background.js`, the CoinGecko permission, and anything marked `eth-only`.

## License

MIT
