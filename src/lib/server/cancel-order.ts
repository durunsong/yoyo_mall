import { NextResponse } from 'next/server';
import { cancelOrder } from '@/lib/payments/cancellation';
export async function cancelResponse(id: string, operator: string) {
  const result = await cancelOrder(id, operator);
  if (result === 'CANCELLED' || result === 'ALREADY')
    return NextResponse.json({
      success: true,
      data: { id, status: 'CANCELLED' },
    });
  return NextResponse.json(
    {
      success: false,
      error: result,
      message: '无法确认取消，请查询支付和预留记录。',
    },
    { status: result === 'MISSING' ? 404 : 409 },
  );
}
