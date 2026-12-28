module.exports = page =>
  page.route('https://js.stripe.com/**', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.Stripe=()=>({createToken(){},createPaymentMethod(){},confirmCardPayment(){},registerAppInfo(){},_registerWrapper(){},elements(){return {create(){return {mount(){},on(){},off(){},destroy(){}}}}},async confirmPayment(input){window.returnPath=input.confirmParams.return_url;if(!window.declined){window.declined=true;return {error:{type:'card_error',message:'Fixture decline'}}}return {paymentIntent:{status:'processing'}}}})`,
    }),
  );
