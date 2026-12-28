import { InvalidPaymentAmount, toStripeMinorUnits } from './stripe-transition';

export function getRefundMinorUnits(
  requestedAmount: number | undefined,
  totalMinorUnits: number,
  refundedMinorUnits: number,
  currency = 'USD',
  inFlight = 0,
): number {
  if (
    !Number.isSafeInteger(totalMinorUnits) ||
    totalMinorUnits <= 0 ||
    !Number.isSafeInteger(refundedMinorUnits) ||
    refundedMinorUnits < 0 ||
    !Number.isSafeInteger(inFlight) ||
    inFlight < 0 ||
    refundedMinorUnits + inFlight > totalMinorUnits
  ) {
    throw new InvalidPaymentAmount('原支付或累计退款金额异常，需核对账单');
  }
  const remaining = totalMinorUnits - refundedMinorUnits - inFlight;
  const amount =
    requestedAmount === undefined
      ? remaining
      : toStripeMinorUnits(requestedAmount, currency);

  if (amount <= 0) throw new InvalidPaymentAmount('退款金额必须大于0');
  if (amount > remaining)
    throw new InvalidPaymentAmount('退款金额超过可退金额');
  return amount;
}
