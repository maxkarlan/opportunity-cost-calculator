# Chrome Web Store listing

Text to paste into the developer dashboard. Upload the zip that `node store/build.js` makes: it leaves out everything to do with crypto.

## Store listing

**Description**

Right before you spend, see what else that money buys.

When you press the final pay button on a checkout, a popup puts the amount beside something you can picture: $1,500, or 5 nights in a London hotel. Which would you rather have? You can keep your money, or press and hold to go ahead.

- Works on Amazon, Shopify, Stripe and PayPal checkouts, Apple Pay and Google Pay, and many other stores, bookings, tickets, food orders and subscriptions that show a total
- Stays out of the way when you're donating
- Works on Klarna, Affirm, Afterpay, Zip and Sezzle pages, and shows the whole cost instead of one installment
- Reads 30 currencies, including US, Canadian and Australian dollars, pounds, euros and yen
- Pick your own language and currency, or let it follow your browser
- More than 50 comparisons across food, fun, things, travel, living and giving. Turn any off, set your own prices, or add your own
- Philanthropy mode: mix in what your money could do for others about half the time, see it every time, or turn it off. Each of these links to a charity's own donation page: GiveWell's top charities, Evidence Action or Innovations for Poverty Action
- Set the smallest amount you want to be asked about
- Your amounts and settings stay in your browser. No account, no ads

Available in English, Spanish, French, German, Italian, Brazilian Portuguese, Dutch and Japanese, and recognizes checkouts in those languages. Some checkouts won't be recognized, and those go through as normal. Comparison prices are rough US estimates, and other currencies are converted at approximate rates. Not affiliated with any store, payment service or charity named here.

**Category:** Tools
**Language:** English, plus the descriptions in [LISTING-translations.md](LISTING-translations.md)
**Images:** `screenshot-1.png` to `screenshot-3.png`, `promo-440x280.png`. The icon is in the zip.

## Privacy tab

**Single purpose:** Shows what else an amount of money buys at the moment you are about to spend it.

**storage:** Saves your settings, recently shown comparisons, and the amount and time of the latest purchase or donation, to avoid asking twice about it. All of it stays in the browser.

**Content scripts on all sites:** A purchase can happen on any website, so the extension has to look for a final pay button and order total wherever you shop. One script runs in the page's own context because browser payment sheets can only be paused there. Nothing runs until the user agrees on the first-run page.

**Remote code:** No.

**Data usage:** Tick "Financial and payment information" (amounts and times, stored locally) and "Website content" (pages are scanned for a pay button and total). Tick all three certification boxes.

**Privacy policy URL:** https://github.com/maxkarlan/opportunity-cost-calculator/blob/main/PRIVACY.md
