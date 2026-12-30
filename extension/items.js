// Shared by content.js and popup.js.
// A wide list of things money buys, from everyday treats to big-ticket items to giving.
// For any amount we pick something that gives a small, easy-to-picture count ("6 nights in London"),
// never a huge one ("6,000 eggs"); giving is the exception and shows its real count. We vary the pick so the same amount doesn't always read the same.
// Prices are rough US ballparks. Giving prices are rough per-unit costs reported by charity
// evaluators and water charities. Every price is editable in the toolbar popup.
// Names are in _locales/ (c_give, c_food, ...), as are translations of the items (i_egg, i_coffee, ...)
const EGG_CATEGORIES = [
  { id: 'mine' }, // added by the user in settings, saved as customItems: [{ id, one, many, price, currency }]
  { id: 'give' },
  { id: 'food' },
  { id: 'fun' },
  { id: 'stuff' },
  { id: 'travel' },
  { id: 'living' }
];

// Where the "give instead" link on a giving popup goes (an item's `to`). Gifts go to the charity's general,
// unrestricted funds, on the charity's own site. GiveWell is the exception: its unrestricted fund mostly pays its own
// running costs, so its link is the Top Charities Fund, which goes to all its top charities. That covers the surgeries
// too, as no GiveWell top charity does those. Evidence Action runs deworming and safe water, both funded by GiveWell
// and started at Innovations for Poverty Action (IPA). IPA tested the programs that give poor families livestock,
// and ran and tested phone tutoring in the Philippines (weekly 20-minute calls for 8 weeks, about $12 a child).
// Forms that can't read an amount from the link get #oc-give, which give-fill.js types in. Against Malaria Foundation asks
// for the donor's details before the amount, so there the donor types it.
const EGG_CHARITIES = {
  amf:      { the: true, name: 'Against Malaria Foundation', url: 'https://www.againstmalaria.com/Donate.aspx' },
  mc:       { name: 'Malaria Consortium', url: 'https://www.malariaconsortium.org/mc-us/how-to-donate-to-mc-us/donate-now-to-mc-us#oc-give=AMOUNT' },
  hki:      { name: 'Helen Keller Intl', url: 'https://giving.helenkellerintl.org/-/XNLWLYAM?amount=AMOUNT&currency=USD&recurring=once' },
  givewell: { the: true, name: 'GiveWell Top Charities Fund', url: 'https://secure.givewell.org/#oc-give=AMOUNT' },
  evidence: { name: 'Evidence Action', url: 'https://www.evidenceaction.org/donate?form=donateevidenceaction&amount=AMOUNT&currency=USD&recurring=once' },
  ipa:      { name: 'Innovations for Poverty Action', url: 'https://donate.poverty-action.org/campaign/736215/donate#oc-give=AMOUNT' }
};

// whole: true means the count is never shown as a half (you can't half-fund a surgery)
const EGG_DEFAULT_ITEMS = [
  // Giving. Shown in its plain unit with the real count ("1,500 kids dewormed for a year"):
  // the size of that number is the point, so the small-count rule doesn't apply here.
  { id: 'deworm1',   cat: 'give', to: 'evidence', whole: true, emoji: '💊', one: 'kid dewormed for a year',                           many: 'kids dewormed for a year',                             price: 1 },
  { id: 'vitamina',  cat: 'give', to: 'hki', whole: true, emoji: '🧡', one: 'kid given vitamin A for a year',                    many: 'kids given vitamin A for a year',                      price: 2 },
  { id: 'bednet',    cat: 'give', to: 'amf', whole: true, emoji: '🛏️', one: 'malaria bed net',                                   many: 'malaria bed nets',                                     price: 6 },
  { id: 'smc1',      cat: 'give', to: 'mc', whole: true, emoji: '🦟', one: 'kid given 4 months of malaria-prevention pills',    many: 'kids given 4 months of malaria-prevention pills',      price: 7 },
  { id: 'tutoring',  cat: 'give', to: 'ipa', whole: true, emoji: '📞', one: 'kid given 2 months of math tutoring by phone',      many: 'kids given 2 months of math tutoring by phone',        price: 12 },
  { id: 'cataract',  cat: 'give', to: 'givewell', whole: true, emoji: '👁️', one: 'sight-restoring cataract surgery',                  many: 'sight-restoring cataract surgeries',                   price: 100 },
  { id: 'cleft',     cat: 'give', to: 'givewell', whole: true, emoji: '🙂', one: 'cleft-repair surgery for a kid',                    many: 'cleft-repair surgeries for kids',                      price: 400 },
  { id: 'cow',       cat: 'give', to: 'ipa', whole: true, emoji: '🐄', one: 'dairy cow for a family in poverty',                 many: 'dairy cows for families in poverty',                   price: 500 },
  { id: 'life',      cat: 'give', to: 'givewell', whole: true, emoji: '❤️', one: "kid's life saved, by charity evaluators' estimates", many: "kids' lives saved, by charity evaluators' estimates", price: 5000 },
  { id: 'well',      cat: 'give', to: 'evidence', whole: true, emoji: '💧', one: 'clean-water well for a village',                    many: 'clean-water wells for villages',                       price: 10000 },

  // Food and drink
  { id: 'egg',       cat: 'food', emoji: '🥚', one: 'egg',                          many: 'eggs',                          price: 0.2 },
  { id: 'coffee',    cat: 'food', emoji: '☕', one: 'latte',                        many: 'lattes',                        price: 6 },
  { id: 'beer',      cat: 'food', emoji: '🍺', one: 'pint at a bar',                many: 'pints at a bar',                price: 8 },
  { id: 'burrito',   cat: 'food', emoji: '🌯', one: 'burrito',                      many: 'burritos',                      price: 13 },
  { id: 'pizza',     cat: 'food', emoji: '🍕', one: 'large pizza',                  many: 'large pizzas',                  price: 22 },
  { id: 'sushi',     cat: 'food', emoji: '🍣', one: 'sushi dinner',                 many: 'sushi dinners',                 price: 45 },
  { id: 'dinner',    cat: 'food', emoji: '🍝', one: 'nice dinner for two',          many: 'nice dinners for two',          price: 120 },
  { id: 'groceries', cat: 'food', emoji: '🛒', one: 'week of groceries',            many: 'weeks of groceries',            price: 160 },
  { id: 'tasting',   cat: 'food', emoji: '🍷', one: 'tasting menu for two with wine', many: 'tasting menus for two with wine', price: 800 },

  // Fun
  { id: 'movie',     cat: 'fun', emoji: '🎬', one: 'movie ticket',                  many: 'movie tickets',                 price: 16 },
  { id: 'book',      cat: 'fun', emoji: '📚', one: 'new paperback',                 many: 'new paperbacks',                price: 18 },
  { id: 'streaming', cat: 'fun', emoji: '📺', one: 'month of streaming',            many: 'months of streaming',           price: 20 },
  { id: 'game',      cat: 'fun', emoji: '🎮', one: 'new video game',                many: 'new video games',               price: 70 },
  { id: 'massage',   cat: 'fun', emoji: '💆', one: 'hour-long massage',             many: 'hour-long massages',            price: 110 },
  { id: 'concert',   cat: 'fun', emoji: '🎤', one: 'concert ticket',                many: 'concert tickets',               price: 180 },
  { id: 'ski',       cat: 'fun', emoji: '⛷️', one: 'day of skiing',                 many: 'days of skiing',                price: 200 },
  { id: 'festival',  cat: 'fun', emoji: '🎪', one: 'music festival weekend pass',   many: 'music festival weekend passes', price: 450 },

  // Things
  { id: 'jeans',     cat: 'stuff', emoji: '👖', one: 'pair of jeans',               many: 'pairs of jeans',                price: 60 },
  { id: 'sneakers',  cat: 'stuff', emoji: '👟', one: 'pair of running shoes',       many: 'pairs of running shoes',        price: 130 },
  { id: 'earbuds',   cat: 'stuff', emoji: '🎧', one: 'pair of wireless earbuds',    many: 'pairs of wireless earbuds',     price: 180 },
  { id: 'console',   cat: 'stuff', emoji: '🕹️', one: 'game console',                many: 'game consoles',                 price: 650 },
  { id: 'phone',     cat: 'stuff', emoji: '📱', one: 'new flagship phone',          many: 'new flagship phones',           price: 1200 },
  { id: 'laptop',    cat: 'stuff', emoji: '💻', one: 'new laptop',                  many: 'new laptops',                   price: 1200 },
  { id: 'ebike',     cat: 'stuff', emoji: '🚲', one: 'e-bike',                      many: 'e-bikes',                       price: 1800 },
  { id: 'car',       cat: 'stuff', emoji: '🚗', one: 'used car',                    many: 'used cars',                     price: 27000 },
  { id: 'tesla',     cat: 'stuff', emoji: '⚡', one: 'new Tesla Model 3',           many: 'new Tesla Model 3s',            price: 38400 },

  // Travel
  { id: 'gas',       cat: 'travel', emoji: '⛽', one: 'tank of gas',                 many: 'tanks of gas',                  price: 50 },
  { id: 'london',    cat: 'travel', emoji: '🛏️', one: 'night in a London hotel',     many: 'nights in a London hotel',      price: 300 },
  { id: 'domestic',  cat: 'travel', emoji: '🛫', one: 'round-trip domestic flight',  many: 'round-trip domestic flights',   price: 550 },
  { id: 'weekend',   cat: 'travel', emoji: '🏖️', one: 'weekend getaway',             many: 'weekend getaways',              price: 800 },
  { id: 'flight',    cat: 'travel', emoji: '✈️', one: 'round-trip flight to Europe', many: 'round-trip flights to Europe',  price: 900 },
  { id: 'tokyo',     cat: 'travel', emoji: '🗼', one: 'week-long trip to Tokyo',     many: 'week-long trips to Tokyo',      price: 4000 },
  { id: 'honeymoon', cat: 'travel', emoji: '🏝️', one: 'two-week honeymoon',          many: 'two-week honeymoons',           price: 9000 },

  // Living
  { id: 'gym',       cat: 'living', emoji: '🏋️', one: 'month at the gym',            many: 'months at the gym',             price: 50 },
  { id: 'utilities', cat: 'living', emoji: '💡', one: 'month of utilities',          many: 'months of utilities',           price: 360 },
  { id: 'carpay',    cat: 'living', emoji: '🚙', one: 'monthly car payment',         many: 'monthly car payments',          price: 550 },
  { id: 'daycare',   cat: 'living', emoji: '🧸', one: 'month of daycare',            many: 'months of daycare',             price: 1400 },
  { id: 'rent',      cat: 'living', emoji: '🏠', one: 'month of rent',               many: 'months of rent',                price: 1800 },
  { id: 'college',   cat: 'living', emoji: '🎓', one: 'semester of community college', many: 'semesters of community college', price: 2000 },
  { id: 'tuition',   cat: 'living', emoji: '🎓', one: 'year of in-state tuition',    many: 'years of in-state tuition',     price: 12300 },
  { id: 'rentyear',  cat: 'living', emoji: '🏢', one: 'year of rent',                many: 'years of rent',                 price: 21600 },
  { id: 'salary',    cat: 'living', emoji: '💼', one: 'year of a median US salary',  many: 'years of a median US salary',   price: 64000 },
  { id: 'downpay',   cat: 'living', emoji: '🔑', one: 'house down payment',          many: 'house down payments',           price: 64000 },
  { id: 'house',     cat: 'living', emoji: '🏡', one: 'median US house',             many: 'median US houses',              price: 409000 }
];

// The sweet spot: counts between about 2 and 10 are easiest to feel.
const EGG_TARGET_COUNT = 4;
const EGG_MIN_COUNT = 1.5;
const EGG_MAX_COUNT = 12;
const EGG_GIVE_WEIGHT = 1;            // giving items are equally likely among themselves
const EGG_MINE_WEIGHT = 3;            // something you added yourself comes up more often than a built-in item
const EGG_GIVE_HEADLINE_RATE = 0.5;  // how often the headline is a giving comparison

// The built-in items plus the user's own
function eggAllItems(custom) {
  return [...(custom || []).map((i) => ({ ...i, cat: 'mine' })), ...EGG_DEFAULT_ITEMS];
}

function eggUsd({ price, currency }) {
  return currency && currency !== 'USD' ? ocToUsd(price, currency) || price : price;
}

// Merge user overrides ({ [id]: { price, currency, enabled } }) into the default list. Prices come out in US dollars.
// Philanthropy mode: 'full' keeps only giving and 'none' leaves it out, unless that would leave nothing; anything
// else is partial, the usual mix.
function eggResolveItems(overrides, givingMode, custom) {
  overrides = overrides || {};
  const on = eggAllItems(custom).map((item) => {
    const o = overrides[item.id] || {};
    return {
      ...item,
      price: o.price > 0 ? eggUsd(o) : eggUsd(item),
      enabled: o.enabled !== false
    };
  }).filter((i) => i.enabled);
  const wanted = givingMode === 'full' ? on.filter((i) => i.cat === 'give')
    : givingMode === 'none' ? on.filter((i) => i.cat !== 'give') : on;
  return wanted.length ? wanted : on;
}

function eggWeightedPick(list, rnd) {
  const total = list.reduce((sum, c) => sum + c.weight, 0);
  let r = rnd() * total;
  for (const c of list) {
    r -= c.weight;
    if (r <= 0) return c;
  }
  return list[list.length - 1];
}

// Returns { best, alternatives }.
// Every item that lands on a small count is a candidate; the headline is drawn at random among
// them (favoring counts near the target, skipping recently shown ones). Under an everyday headline
// the two alternatives come from other categories, one of them giving; under a giving headline
// the alternatives are giving too.
function eggPickComparison(usd, items, recent, rnd) {
  if (!items.length || !(usd > 0)) return null;
  recent = recent || [];
  rnd = rnd || Math.random;

  const all = items.map((item) => {
    const raw = usd / item.price;
    const count = item.whole ? Math.floor(raw) : raw;
    const give = item.cat === 'give';
    // Giving has no "too many": 1,500 kids is as good a comparison as 6 surgeries
    const score = count < 1 ? 99 : give ? 0 : Math.abs(Math.log(count / EGG_TARGET_COUNT));
    return { item, count, score, weight: give ? EGG_GIVE_WEIGHT : Math.exp(-1.5 * score) * (item.cat === 'mine' ? EGG_MINE_WEIGHT : 1) };
  });

  const affordable = all.filter((c) => c.count >= 1).sort((a, b) => a.score - b.score);
  if (!affordable.length) {
    // Less than one of even the cheapest thing
    const cheapest = all.slice().sort((a, b) => a.item.price - b.item.price)[0];
    return { best: { ...cheapest, count: usd / cheapest.item.price }, alternatives: [] };
  }

  let pool = affordable.filter((c) => c.item.cat === 'give' || (c.count >= EGG_MIN_COUNT && c.count <= EGG_MAX_COUNT));
  if (pool.length < 3) pool = affordable.slice(0, Math.max(3, pool.length));

  // Headline: giving about one time in two, an everyday comparison otherwise
  const giving = pool.filter((c) => c.item.cat === 'give');
  const everyday = pool.filter((c) => c.item.cat !== 'give');
  const side = giving.length && (!everyday.length || rnd() < EGG_GIVE_HEADLINE_RATE) ? giving : everyday;
  const fresh = side.filter((c) => !recent.includes(c.item.id));
  const best = eggWeightedPick(fresh.length ? fresh : side, rnd);

  const alternatives = [];
  const take = (filter) => {
    const options = pool.filter((c) => c !== best && !alternatives.includes(c) && filter(c));
    if (!options.length) return false;
    alternatives.push(eggWeightedPick(options, rnd));
    return true;
  };
  const usedCats = () => [best.item.cat, ...alternatives.map((a) => a.item.cat)];
  if (best.item.cat === 'give') {
    // Under a giving headline, only other giving: a ski trip doesn't belong next to bed nets
    while (alternatives.length < 2 && take((c) => c.item.cat === 'give')) { /* keep taking */ }
    return { best, alternatives };
  }
  // Under an everyday headline: one giving comparison whenever one fits
  take((c) => c.item.cat === 'give');
  while (alternatives.length < 2) {
    if (take((c) => c.item.cat !== 'give' && !usedCats().includes(c.item.cat))) continue;
    if (take((c) => !usedCats().includes(c.item.cat))) continue;
    if (take(() => true)) continue;
    break;
  }
  return { best, alternatives };
}

// { name, url } for a giving item, with the amount in whole dollars filled in
function eggCharity(item, dollars) {
  const { the, name, url } = EGG_CHARITIES[item.to];
  return { name: the && OC_LANG === 'en' ? `the ${name}` : name, url: url.replace('AMOUNT', dollars) };
}

function eggFormatCount(count) {
  if (count < 10) {
    const half = Math.round(count * 2) / 2; // e.g. 2½ nights
    if (half === 0) return '<1';
    return half % 1 === 0 ? String(half) : `${Math.floor(half) || ''}½`;
  }
  return Math.round(count).toLocaleString(ocLocale);
}

// "nights in a London hotel" with its number in front, or wherever the language puts it: translations
// are "one|many", and '#' marks the number when it doesn't come first ("ロンドンのホテル #泊").
function eggPhrase(item, n, count) {
  if (item.cat === 'mine') return count <= 1 ? `${n} ${item.one}` : item.many ? `${n} ${item.many}` : `${n} × ${item.one}`;
  const [one, many] = (ocMsg(`i_${item.id}`) || `${item.one}|${item.many}`).split('|');
  const half = Math.round(count * 2) / 2;
  const single = half === 1 || half === 0.5 || new Intl.PluralRules(OC_LANG).select(half) === 'one'; // French: "1½ nuit"
  const noun = single || !many ? one : many;
  return noun.includes('#') ? noun.replace('#', n) : `${n} ${noun}`;
}

function eggText({ item, count }) {
  const n = eggFormatCount(count);
  return n === '<1' ? ocMsg('lessThan', eggPhrase(item, '1', 1)) : eggPhrase(item, n, count);
}

// For the settings list: "Night in a London hotel"
function eggName(item) {
  if (item.cat === 'mine') return item.one; // as typed
  const text = ocMsg(`i_${item.id}`) || item.one;
  const name = text.includes('#') ? text.replace('#', '1') : text.split('|')[0];
  return name.charAt(0).toUpperCase() + name.slice(1);
}
