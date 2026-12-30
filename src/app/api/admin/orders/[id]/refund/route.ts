import { tracked } from '@/lib/server/audit-route';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { RefundConflict, requestRefund } from '@/lib/payments/refund-ledger';
import { InvalidPaymentAmount } from '@/lib/payments/stripe-transition';
const schema = z
  .object({
    operationId: z.string().uuid(),
    returnId: z.string().uuid().optional(),
    amount: z.number().positive().optional(),
    reason: z
      .enum(['duplicate', 'fraudulent', 'requested_by_customer'])
      .default('requested_by_customer'),
  })
  .strict();
async function handlePOST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (
    !session?.user?.id ||
    !['ADMIN', 'SUPER_ADMIN'].includes(session.user.role ?? '')
  )
    return NextResponse.json(
      { success: false, error: 'UNAUTHORIZED' },
      { status: 403 },
    );
  try {
    const input = schema.parse(await request.json().catch(() => null));
    const data = await requestRefund((await params).id, session.user.id, input);
    return NextResponse.json(
      { success: true, data },
      { status: data.state === 'PENDING' ? 202 : 200 },
    );
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof InvalidPaymentAmount)
      return NextResponse.json(
        {
          success: false,
          error: 'INVALID_REFUND',
          message: '请核对操作编号、金额精度与可退余额',
        },
        { status: 400 },
      );
    if (error instanceof RefundConflict)
      return NextResponse.json(
        {
          success: false,
          error: 'REFUND_CONFLICT',
          message: '退款记录需要核对，请勿重新发起',
        },
        { status: 409 },
      );
    return NextResponse.json(
      {
        success: false,
        error: 'REFUND_UNCERTAIN',
        message: '退款结果待核对，请按原编号查询',
      },
      { status: 500 },
    );
  }
}
export const POST = tracked(handlePOST);
