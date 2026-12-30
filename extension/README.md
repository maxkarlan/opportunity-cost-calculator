# Opportunity Cost Calculator

A Chrome extension that pauses you right before you spend, and shows what else that money buys in a
unit small enough to picture ("$1,500, or 5 nights in a London hotel"). It covers ETH wallet
transactions and ordinary online purchases.

## What it catches

1. **ETH transactions** (`inject.js`): wraps the wallet provider (`window.ethereum` and EIP-6963
   wallets) and steps in before any `eth_sendTransaction` that sends ETH, on Ethereum and the layer-2
   networks that use ETH. Other coins (POL, BNB, testnets) pass through.
2. **Browser payment sheets** (`main-world.js`): `PaymentRequest.show`, Google Pay's
   `loadPaymentData`, Apple Pay's `ApplePaySession.begin`. These carry the exact total.
3. **Checkout buttons** (`detect.js`): the final pay button on Amazon, Shopify, Stripe and PayPal
   checkouts, plus a generic detector (a button like "Place order for $49.99" or "Complete booking" on a payment
   page with a total). Vaguer wording such as "Book now" counts only when a card form is on the page.
4. **Pay-later pages** (`detect.js`): the final button on Klarna, Affirm, Afterpay, Clearpay, Zip and Sezzle. The
   amount is the whole plan ("4 payments of $25" is $100). If you just held to pay for the same purchase
   at the shop, it doesn't ask or count it again.

Donations never bring up the popup (`donation.js`): it goes by the pay button's words, the
page's address, and its title or main heading. A shop order with a donation added still counts as a purchase.

A checkout inside a small embedded frame asks the top page to show the popup (`background.js` relays).
It fails open: no button, no total, or any error lets the spend through.

## The nudge

"Which would you rather have?", with the order beside what else the money buys. Press-and-hold (1.4s)
to go ahead while the other choice counts down and fades, keeping your money as the default.

## Comparisons

More than 50 comparisons across food, fun, things, travel, living and giving (`items.js`). Each popup
shows one, drawn at random from everything that lands on a small count, skipping recent headlines.
Giving comparisons (bed nets, malaria pills, deworming, wells and more) show their real count
("1,500 kids dewormed for a year"), appear about half the time (every time in full philanthropy mode, never in none), and
carry a link to give the same amount to a charity, which also calls off the purchase. Giving prices are rough
ballparks. Each item links to a GiveWell top charity where one does that work (Against Malaria Foundation, Malaria
Consortium, Helen Keller Intl), to Evidence Action for deworming and water, to Innovations for Poverty Action for
phone tutoring and the cow, and to GiveWell's Top Charities Fund for the rest. Gifts are
unrestricted, except to that fund (`EGG_CHARITIES` in `items.js`). Links open the charity's own site; `give-fill.js` types
the amount in where a form can't read it from the link.

## Languages

The popup, settings and first-run page follow the browser's language, or the one picked in settings: English, Spanish, French, German,
Italian, Brazilian Portuguese, Dutch and Japanese, with English for the rest. To add one, copy
`_locales/es`, translate it and list it in `OC_LANGUAGES` (`i18n.js`); comparisons are written "one|many", with `#` where the number goes if it
doesn't come first. The ETH parts are in English only.

## Settings (toolbar icon)

- On/off switch. The extension stays off until you agree on the page that opens after install
- Minimum amount to ask about, in your currency (default about $20; applies to ETH too)
- Currency: what the minimum and prices are shown in. A shop in another currency gets a line with the amount in yours.
  Goes by the browser's country unless you pick one
- Language: the browser's unless you pick one
- Philanthropy mode: partial (the default) shows giving about half the time, full shows only giving, none leaves it out. If every
  giving item is turned off, full falls back to the everyday ones
- Test mode: a badge shows which pay button and total it sees, and a recognized pay button or
  transaction never goes through
- Which comparison items to use, and their prices
- Your own items: a name, an optional plural and a price. They come up more often than the built-in ones, and,
  like those, only when the amount buys a small number of them. Hidden in full philanthropy mode

## Limits

- Knows 30 currencies, converted with European Central Bank rates built into `money.js` (December 29, 2026;
  refresh them with each release). Purchases in any other currency pass through.
- Pay buttons and totals are recognized in English, Spanish, French, German, Italian, Portuguese, Dutch and
  Japanese (`detect.js`, `words.js`). In other languages only shops whose button is known by its code are caught.
- The translations and the non-English checkout wording were not checked by native speakers or on live shops.
- Can't see purchases in phone apps or auto-renewing subscriptions.
- PayPal's live checkout, the pay-later pages and real MetaMask are not yet verified.

## Install

chrome://extensions → Developer mode → Load unpacked → select this folder.

## ETH and privacy

This applies only when installed from source. When a site asks your wallet to send, the extension reads
the amount and network. When you're about to send ETH it asks CoinGecko for the price; the request
doesn't include your amount, wallet or the site, but CoinGecko sees your IP address.
Everything else is in the [privacy policy](../PRIVACY.md).
