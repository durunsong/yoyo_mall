module.exports = page =>
  page.route('https://js.stripe.com/**', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.Stripe=key=>{
        window.receivedFixtureKey = key === 'pk_test_checkoutFixture';
        return {createToken(){},createPaymentMethod(){},confirmCardPayment(){},registerAppInfo(){},_registerWrapper(){},elements(){return {create(){return {mount(){},on(){},off(){},destroy(){}}}}},async confirmPayment(input){window.returnPath=input.confirmParams.return_url;if(!window.declined){window.declined=true;return {error:{type:'card_error',message:'Fixture decline'}}}return {paymentIntent:{status:'processing'}}}};
      }`,
    }),
  );

module.exports.checkKey = async page => {
  if (process.env.YOYO_JOURNEY === '1') {
    require('node:assert/strict').equal(
      await page.evaluate(() => window.receivedFixtureKey),
      true,
      'Checkout must initialize Stripe with the build fixture public key',
    );
  }
};
