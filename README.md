# Opportunity Cost Calculator

An opportunity cost calculator for EVM transactions: a Chrome extension (Manifest V3) that steps in before your wallet sends a transaction and tells you what else that money buys, in units small enough to feel: "You're giving up 3 nice dinners for two", not "6,000 eggs".

![An OpenSea checkout interrupted: sending 0.32 ETH means giving up 3 nice dinners for two](demo.jpg)

## Install

1. Clone or download this repository somewhere permanent.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `extension` folder.
4. Buy something with ETH on any site.

## How it works

- A script in the page wraps the wallet provider (`window.ethereum` and any EIP-6963 announced wallets) and pauses every `eth_sendTransaction` that sends value, on any EVM chain the wallet is connected to.
- The extension converts the amount to dollars with the live ETH price from CoinGecko, then picks the item from a ladder (eggs, lattes, dinners, concert tickets, nights in London, flights, rent, cars, houses) that gives a small, easy-to-picture count, with two neighbors as alternatives. It also shows how much you've sent in the last 30 days.
- **Keep my ETH** is the default and rejects the transaction. **Hold to send** has to be pressed and held, and the things you're giving up disappear one by one while you hold it.
- Click the toolbar icon to turn comparison items on or off and set your own prices.

Everything runs locally; the only network request is the ETH price.

## License

MIT
