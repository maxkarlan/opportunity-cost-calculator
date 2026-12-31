// Is this money a donation? Then the popup stays away and the amount isn't counted as spending.
// An ordinary shop that offers to add a donation to an order is still a purchase, so only the pay
// button's own words, the page's address, and its title or main heading count.
const OC_DONATION_BUTTON = /^((yes,? |please )?(donate|give)(?!\s+(as )?(a |an )?gifts?\b)|(make|complete|confirm|submit|send|finish) (a |my |your |the )?(\S+ )?donation|donar|donaci[oó]n|((realizar|hacer|enviar|completar|confirmar|finalizar) (la |una |mi |tu )?donaci[oó]n)|donner|(je )?(donne|fais un don)|faire un don|(valider|confirmer|finaliser) (le |mon |votre )?don|(jetzt |online )?spende(n)?|dona|(completa|conferma|effettua|invia|fai) (la |una )?donazione|doar|(fazer|confirmar|concluir|finalizar|enviar) (a |uma |minha )?doa[çc][ãa]o|(nu )?doneren|doneer|donatie (afronden|bevestigen|voltooien)|(今すぐ)?(ご)?寄付|(今すぐ)?(ご)?寄附|募金)(?!\p{L})|(寄付|寄附|募金)(する|を(確定|完了)(する)?)$/iu;

const OC_DONATION_HOST = /^(donate|donation|donations|give|giving|donar|dons?|spende|spenden|dona|donazioni|doar|doneren|doneer)\.|(^|\.)(givedirectly\.org|evidenceaction\.org|poverty-action\.org|againstmalaria\.com|malariaconsortium\.org|actblue\.com|winred\.com|gofundme\.com|donorbox\.org|justgiving\.com|every\.org|classy\.org|givebutter\.com|fundraiseup\.com|globalgiving\.org|betterplace\.org|zeffy\.com|givewell\.org)$/i;

const ocDonationName = 'donate|donations?|give-now|donar|donaci[oó]n(?:es)?|faire-un-don|dons?(?=/|$)|spenden?|dona(?=/|$)|donazion[ei]|doar|doa[çc][ãa]o|doa[çc][õo]es|doneren|doneer|donaties?|寄付|寄附|募金';
const OC_DONATION_PATH = new RegExp(`(^|[/_-])(${ocDonationName})(?![\\p{L}\\d])`, 'iu');
const OC_SHOP_PATH = /\/(products?|collections|shop|store|cart|item|p|dp)\//i;

// "Donate to the Red Cross", "Make a donation", "Jetzt spenden", "ご寄付のお願い"
const OC_DONATION_TITLE = /(?<!\p{L})(donat(e|ions?|ing)|donar|donaci[oó]n(es)?|faire un don|(votre|mon) don|spenden?|donazion[ei]|doar|doa[çc]([ãa]o|[õo]es)|doneren|doneer|donaties?)(?!\p{L})|寄付|寄附|募金/iu;

function ocDonationWords(button) {
  const text = ocButtonText(button);
  return text.length <= 80 && !OC_ORDER_WORDS.test(text) && OC_DONATION_BUTTON.test(ocOtherWords(text));
}

// "Place order" pays for goods, whatever a heading says about rounding up for charity
const OC_ORDER_WORDS = /order|purchase|\bbuy|pedido|compra|command|achat|achet|bestell|kauf|ordin|acquist|encomenda|bestel|aankoop|kopen|注文|購入/i;

function ocDonationPage(button) {
  if (OC_DONATION_HOST.test(location.hostname)) return true;
  const path = ocPath();
  if (OC_SHOP_PATH.test(path)) return false;
  if (OC_DONATION_PATH.test(path)) return true;
  const adapter = ocAdapter();
  const shop = (adapter && /^(Amazon|Shopify)$/.test(adapter.name)) || (button && OC_ORDER_WORDS.test(ocText(button)));
  if (!shop) {
    if (OC_DONATION_TITLE.test(document.title)) return true;
    const heading = [...document.querySelectorAll('h1')].find(ocVisible); // only the first: a "round up" box can have its own
    if (heading && OC_DONATION_TITLE.test(ocText(heading))) return true;
  }
  // A donation form embedded in another page, or a payment page it led to
  try { return !!document.referrer && (window.top !== window || !!adapter) && ocDonationUrl(new URL(document.referrer)); } catch (e) { return false; }
}

function ocDonationUrl(url) {
  return OC_DONATION_HOST.test(url.hostname) || (OC_DONATION_PATH.test(decodeURIComponent(url.pathname)) && !OC_SHOP_PATH.test(url.pathname));
}

// button is null for browser payment sheets, which don't come from a button we saw
function ocIsDonation(button) {
  return (!!button && ocDonationWords(button)) || ocDonationPage(button);
}
