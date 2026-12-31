const assert = require('node:assert/strict');
const packs = {
  'ja-JP': require('../../docs/language-packs/ja-JP.json'),
  'fr-FR': require('../../docs/language-packs/fr-FR.json'),
};
function sample(locale, complete = false) {
  const pack = structuredClone(packs[locale]);
  if (locale === 'fr-FR' && !complete) delete pack.navigation.language;
  return pack;
}
module.exports = { sample };
if (require.main === module) {
  const ja = sample('ja-JP'),
    fr = sample('fr-FR');
  assert.equal(fr.product.addToCart, 'Ajouter au panier');
  assert.equal(ja.product.addToCart, 'カートに入れる');
  assert.equal(fr.navigation.language, undefined);
  assert.equal(fr.navigation.changeLanguage, 'Changer de langue');
  assert.equal(ja.checkout.payment.payAmount, '{{amount}} を支払う');
  assert.notEqual(fr.checkout.quote?.confirm, ja.checkout.quote?.confirm);
}
