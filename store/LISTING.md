# Chrome Web Store listing

Text to paste into the developer dashboard. Don't list shops, payment brands, languages or currencies in any description: the store rejected 2.6 for that as keyword spam. Upload the zip that `node store/build.js` makes: it leaves out everything to do with crypto.

## Store listing

**Description**

Right before you spend, see what else that money buys.

When you press the final pay button on a checkout, a popup puts the amount beside something you can picture: $1,500, or 5 nights in a London hotel. Which would you rather have? You can keep your money, or press and hold to go ahead.

- Works on many online checkouts that show a total
- With pay-later plans, shows the whole cost instead of one installment
- Stays out of the way when you're donating
- Choose from more than 50 comparisons, set your own prices, or add your own
- Philanthropy mode: see what the same amount could do for others about half the time, every time, or never, with a link to give to a charity instead
- Set the smallest purchase you want to be asked about
- Pick your language and currency, or let it follow your browser
- Your amounts and settings stay in your browser. No account, no ads

Some checkouts won't be recognized, and those go through as normal. Comparison prices are rough US estimates, and other currencies are converted at approximate rates. Not affiliated with the charities it links to.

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
