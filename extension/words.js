// Checkout wording in Spanish, French, German, Italian, Portuguese, Dutch and Japanese, used by detect.js,
// which holds the English. The page's own language counts here, not the browser's, so all are always tried.
// Wording that only leads to the checkout ("Tramitar pedido", "Zur Kasse", "Afrekenen") is left out on purpose.
const ocWordList = (...parts) => new RegExp(`^(${parts.join('|')})$`, 'iu');

// "Charge me now". Needs a checkout page, like OC_PAY_TEXT.
const OC_PAY_WORDS = ocWordList(
  // Spanish
  'pagar( ahora| (con|de forma) \\p{L}+| el total| y finalizar)?', '(realizar|hacer|enviar|finalizar|completar|confirmar|terminar) (el |la |mi |tu |su )?(pedido|pago|compra|reserva|donaci[oó]n)( y pagar)?',
  '(finalizar|confirmar|aceptar|reservar|comprar|suscribirse|pedir) y pagar', 'comprar ahora', 'donar( ahora)?', 'pedido con obligaci[oó]n de pago',
  // French
  'payer( maintenant| par carte| ma commande| la commande| en ligne)?', '(passer|valider|confirmer|finaliser|envoyer) (la |ma |votre |mon |le |l[\'’])?(commande|paiement|achat|r[ée]servation|don)( et payer)?',
  '(commander|confirmer|valider|accepter|r[ée]server|acheter|s[\'’]abonner) et payer', 'commander( maintenant)?', 'acheter maintenant', 'commande(r)? avec obligation de paiement', '(faire un don|donner)( maintenant)?',
  // German
  '(jetzt |sicher |sofort )?(be)?zahlen', '(jetzt )?(zahlungspflichtig|kostenpflichtig|verbindlich) (bestellen|buchen|kaufen|reservieren|abonnieren)', '(jetzt )?(kaufen|bestellen)', '(kaufen|bestellen|buchen|best[äa]tigen|zustimmen|abonnieren) (und|&) (be)?zahlen',
  '(bestellung|kauf|zahlung|buchung) (abschlie(ß|ss)en|aufgeben|best[äa]tigen|absenden|abschicken)', '(jetzt )?spenden',
  // Italian
  'paga( ora| adesso| con carta)?', '(effettua|invia|completa|concludi|conferma|finalizza) (l[\'’]|il |la |il tuo )?(ordine|acquisto|pagamento|prenotazione|donazione)( e paga)?', '(ordina|conferma|accetta|prenota|acquista|abbonati) e paga',
  '(acquista|ordina)( ora| adesso)?', 'ordine con obbligo di pagamento', 'dona( ora)?',
  // Portuguese
  'pagar (agora|com \\p{L}+|o total)', '(fazer|enviar|finalizar|concluir|confirmar|completar|fechar) (o |a |meu |minha |seu )?(pedido|compra|pagamento|reserva|encomenda|doa[çc][ãa]o)( e pagar)?', '(finalizar|confirmar|aceitar|reservar|comprar|assinar) e pagar', 'comprar agora', 'doar( agora)?',
  // Dutch
  '(nu |veilig |direct )?betalen', 'betaal( nu| veilig| direct)?', '(bestelling|aankoop|betaling|boeking|reservering) (plaatsen|afronden|bevestigen|voltooien)', '(plaats|bevestig|voltooi) (je |uw |mijn |de )?(bestelling|aankoop|betaling|boeking|reservering)', '(nu )?(bestellen|kopen)', '(bestellen|bevestigen|boeken|reserveren|akkoord) (en|&) betalen', 'bestelling met betaalverplichting', 'bestelling met betalingsverplichting', '(nu )?doneren',
  // Japanese
  '(今すぐ)?(お)?支払(う|い)(する)?', '(お)?支払いを(確定|完了)(する)?', '(ご)?(注文|購入|予約|寄付)を(確定|完了)(する)?', '(ご)?(注文|購入|予約|寄付)(を)?確定(する)?', '(今すぐ)?(注文|寄付)する', '(注文|購入)して支払う'
);

// Just as common where nothing is charged yet. Needs card fields, like OC_MAYBE_PAY_TEXT.
const OC_MAYBE_PAY_WORDS = ocWordList(
  'comprar', 'reservar( ahora| agora)?', 'suscribirse( ahora)?', 'suscribirme', 'assinar( agora)?', 'confirmar', 'enviar',
  'acheter', 'r[ée]server( maintenant)?', 's[\'’]abonner( maintenant)?', 'confirmer', 'valider',
  '(jetzt )?(buchen|reservieren|abonnieren|best[äa]tigen)', 'absenden',
  'prenota( ora)?', 'abbonati( ora)?', 'conferma', 'invia',
  '(nu )?(boeken|reserveren|abonneren)', 'boek nu', 'reserveer( nu)?', 'abonneer( nu)?', 'bevestig(en)?', 'verzenden',
  '(今すぐ)?(購入|予約|登録|申し込)(する|む)', '確定(する)?', '送信(する)?'
);

// Final button on a pay-later company's page, and wording there that means something else
const OC_LATER_WORDS = /^(jetzt |nu |kauf |kaufen |bestellung |zahlung |bestelling |aankoop )?(pagar|confirmar|aceptar|aceitar|comprar|finalizar|concluir|realizar|payer|confirmer|accepter|valider|acheter|finaliser|(be)?zahlen|best[äa]tigen|zustimmen|kaufen|abschlie(ß|ss)en|paga|conferma|accetta|acquista|completa|betalen|betaal|bevestig(en)?|akkoord|kopen|plaatsen|afronden)(?!\p{L})|(支払う|確定する|購入する|同意する)$/iu;
const OC_LATER_NOT_WORDS = /tel[ée]fono|telefon|t[ée]l[ée]phone|telefoon|celular|handy|m[óo]vil|e-?mail|correo|courriel|c[óo]di(go|ce)|\bcode|identi|n[úu]mero|num[ée]ro|nummer|direcci[óo]n|adres|indirizzo|endere[çc]o|datos|dados|dati|daten|gegevens|coordonn[ée]es|tarjeta|carte|carta|kaart|karte|cart[ãa]o|ban(co|ca|que|k)|contrase[ñn]a|mot de passe|passwor|wachtwoord|senha|m[áa]s tarde|plus tard|sp[äa]ter|pi[ùu] tardi|depois|\blater\b|mes(es|i)\b|mois|mona(t|te)|maanden|cuotas|plazos|\brat(e|en)\b|parcelas|vezes|\bfois\b|termijnen|(^| )(en|em|in) \d|電話|番号|コード|メール|住所|カード|銀行|パスワード|あとで|後で|方法|\d回/iu;

// Labels of the final amount, best first, like OC_TOTAL_LABELS
const OC_TOTAL_WORDS = [
  /^(total (del pedido|de la compra|de la commande|de la reserva|de la r[ée]servation|do pedido|da compra|da reserva|general|g[ée]n[ée]ral|geral)|totale (dell['’])?(ordine|acquisto|prenotazione)|bestell(summe|wert)|gesamt(summe|betrag|preis)|endbetrag|rechnungsbetrag|(bestel|eind)totaal|totaal(bedrag|prijs)|(ご)?注文(の)?合計|(ご)?請求(金)?額(合計)?|(お)?支払い?(合計|金額|総額)(合計)?)(?!\p{L})/iu,
  /^(total (a pagar|[àa] payer)|totale da pagare|importe total|importo totale|montant total|valor total|net [àa] payer|zu zahlen(der betrag)?|zahlbetrag|(totaal )?te betalen|a pagar( hoy| hoje)?|[àa] payer( aujourd['’]hui)?|総(合計|額|計)|合計(金)?額)(?!\p{L})/iu,
  /^(totale?|gesamt|summe|totaal|合計)(?!\p{L})/iu
];
// Partial totals, taxes, savings and points
const OC_NOT_TOTAL_WORDS = /sous-?\s?total|zwischensumme|tussentotaal|小計|ahorr|descuento|[ée]conomi[es]|remise|r[ée]duction|erspar|rabatt|gespart|risparmi|sconto|desconto|korting|bespar|割引|値引|ポイント|消費税$|税額|total(e|es|aux)? (de |des |delle |dos |das )?(impuestos|impostos|taxes|imposte|tasse|art[íi]culos|articles|articoli|itens|items|productos|produits)|(gesamt|totaal) (steuern?|btw|artikel)/iu;

// "4 pagos de 25 €", "3 fois 40 €", "10x de R$ 30"
const OC_PLAN_WORDS = /(\d{1,2})\s*(?:[x×]|回\s*[x×]|(?:\p{L}+\s)?(?:pagos|plazos|cuotas|paiements|versements|mensualit[ée]s|[ée]ch[ée]ances|fois|raten|monatsraten|zahlungen|rate|pagamenti|parcelas|presta[çc][õo]es|pagamentos|vezes|termijnen|betalingen)(?:\s\p{L}+[ae]les)?(?:\s(?:sin|sans|ohne|senza|sem|zonder)\s\p{L}+)?)\s*(?:(?:de|du|von|zu|[àa]|je|da|di|van)\s+){1,2}(?=[^\d,;]{0,5}\d)|(\d{1,2})\s*fois\s*(?=\d)/iu;
const OC_NOT_PLAN_WORDS = /l[íi]mite|limiet|disponib|disponív|verf[üu]gbar|beschikbaar|hasta|jusqu|bis zu|fino a|\bat[ée] |tot wel|ahorr|[ée]conomis|sparen|risparmi|econom|bespaar|m[íi]nim|mindest|限度|利用可能|最大|まで/iu;

// Checkout addresses: /kasse, /paiement, /finalizar-compra ...
const OC_CHECKOUT_PATH = /\/(kasse|kassa|bezahlen|zahlung|bestellen|bestellung|paiement|payer|commande|commander|validation|pago|pagar|pagamento|cassa|pedido|realizar-pedido|finalizar(-(compra|pedido))?|finaliser|finalisation|afrekenen|betalen|betaling|bestelling|spenden|spende|donar|faire-un-don|don|dona|doar|doneren|reservar?|r[ée]servation|buchen|buchung|prenota(zione)?|boeken)(?![\p{L}\d])/iu;
