const assert = require('node:assert/strict');
const fs = require('node:fs');
const reference = Object.fromEntries(
  fs
    .readdirSync('public/locales/en-US')
    .filter(f => f.endsWith('.json') && f !== 'admin.json')
    .map(f => [
      f.slice(0, -5),
      JSON.parse(fs.readFileSync('public/locales/en-US/' + f, 'utf8')),
    ]),
);
function sample(locale) {
  const fr = locale === 'fr-FR';
  const pack = structuredClone(reference);
  pack.product.addToCart = pack.common.addToCart = fr
    ? 'Ajouter au panier'
    : 'カートに入れる';
  pack.checkout.quote.confirm = fr ? 'Confirmer et payer' : '確認して支払う';
  pack.checkout.quote.review = fr ? 'Vérifier le total' : '合計を確認';
  pack.cart.proceedToCheckout = fr ? 'Passer à la caisse' : 'レジへ進む';
  pack.navigation.openCart = fr ? 'Ouvrir le panier' : 'カートを開く';
  if (fr) delete pack.navigation.language;
  return pack;
}
module.exports = { sample };
if (require.main === module) {
  const ja = sample('ja-JP'),
    fr = sample('fr-FR');
  assert.equal(fr.product.addToCart, 'Ajouter au panier');
  assert.equal(ja.product.addToCart, 'カートに入れる');
  assert.equal(fr.navigation.language, undefined);
  assert.notEqual(fr.checkout.quote?.confirm, ja.checkout.quote?.confirm);
}
