// Shared by content.js and popup.js.
// A ladder of everyday-to-big-ticket purchases. For any amount, we pick the item that gives a
// small, easy-to-picture count ("6 nights in London"), not a huge one ("6,000 eggs").
// Prices are rough US/2026 ballparks; users can edit them in the toolbar popup.
const EGG_DEFAULT_ITEMS = [
  { id: 'egg',      emoji: '🥚', one: 'egg',                          many: 'eggs',                          price: 0.25 },
  { id: 'coffee',   emoji: '☕', one: 'latte',                        many: 'lattes',                        price: 6 },
  { id: 'burrito',  emoji: '🌯', one: 'burrito',                      many: 'burritos',                      price: 13 },
  { id: 'movie',    emoji: '🎬', one: 'movie ticket',                 many: 'movie tickets',                 price: 16 },
  { id: 'dinner',   emoji: '🍝', one: 'nice dinner for two',          many: 'nice dinners for two',          price: 120 },
  { id: 'concert',  emoji: '🎤', one: 'concert ticket',               many: 'concert tickets',               price: 180 },
  { id: 'london',   emoji: '🛏️', one: 'night in a London hotel',      many: 'nights in a London hotel',      price: 300 },
  { id: 'flight',   emoji: '✈️', one: 'round-trip flight to Europe',  many: 'round-trip flights to Europe',  price: 900 },
  { id: 'rent',     emoji: '🏠', one: 'month of rent',                many: 'months of rent',                price: 1800 },
  { id: 'tokyo',    emoji: '🗼', one: 'week-long trip to Tokyo',      many: 'week-long trips to Tokyo',      price: 4000 },
  { id: 'car',      emoji: '🚗', one: 'used car',                     many: 'used cars',                     price: 25000 },
  { id: 'tesla',    emoji: '⚡', one: 'new Tesla Model 3',            many: 'new Tesla Model 3s',            price: 42000 },
  { id: 'downpay',  emoji: '🔑', one: 'house down payment',           many: 'house down payments',           price: 85000 },
  { id: 'house',    emoji: '🏡', one: 'median US house',              many: 'median US houses',              price: 420000 }
];

// The sweet spot: counts between about 2 and 10 are easiest to feel.
const EGG_TARGET_COUNT = 4;

// Merge user overrides ({ [id]: { price, enabled } }) into the default ladder.
function eggResolveItems(overrides) {
  overrides = overrides || {};
  return EGG_DEFAULT_ITEMS.map((item) => {
    const o = overrides[item.id] || {};
    return {
      ...item,
      price: o.price > 0 ? o.price : item.price,
      enabled: o.enabled !== false
    };
  }).filter((i) => i.enabled).sort((a, b) => a.price - b.price);
}

// Returns { best, alternatives } where best is the item whose count lands closest to the target.
function eggPickComparison(usd, items) {
  if (!items.length || !(usd > 0)) return null;
  const scored = items.map((item) => {
    const count = usd / item.price;
    // log-distance from the target; anything under 1 is penalized heavily
    const score = Math.abs(Math.log(count / EGG_TARGET_COUNT)) + (count < 1 ? 5 : 0);
    return { item, count, score };
  });
  scored.sort((a, b) => a.score - b.score);
  const best = scored[0];
  const idx = items.indexOf(best.item);
  const neighbors = [items[idx - 1], items[idx + 1]]
    .filter(Boolean)
    .map((item) => ({ item, count: usd / item.price }))
    .filter((c) => c.count >= 1);
  return { best, alternatives: neighbors };
}

function eggFormatCount(count) {
  if (count < 10) {
    const half = Math.round(count * 2) / 2; // e.g. 2½ nights
    if (half === 0) return '<1';
    return half % 1 === 0 ? String(half) : `${Math.floor(half) || ''}½`;
  }
  return Math.round(count).toLocaleString();
}

// Splits a comparison into its number and noun, e.g. { n: '5', noun: 'nights in a London hotel' }
function eggParts({ item, count }) {
  const n = eggFormatCount(count);
  if (n === '<1') return { n: 'less than 1', noun: item.one };
  return { n, noun: n === '1' || n === '½' ? item.one : item.many };
}

function eggLabel(c) {
  const { n, noun } = eggParts(c);
  return `${n} ${noun}`;
}
