'use client';
import type { ReturnView } from '@/components/order-returns';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/currency';
import type { refundSummary } from '@/lib/payments/refund-ledger';
import {
  fromStripeMinorUnits,
  isStripeAmount,
  toStripeMinorUnits,
} from '@/lib/payments/stripe-transition';
import { toast } from 'sonner';
type Summary = ReturnType<typeof refundSummary>;
type Request = {
  returnId?: string;
  operationId: string;
  amount?: number;
  reason?: string;
};
export function RefundForm({
  orderId,
  claims = [],
  summary,
  refresh,
}: {
  orderId: string;
  claims?: ReturnView[];
  summary: Summary;
  refresh: () => Promise<void>;
}) {
  const { currency, operations, available, inFlight, refundedAmount } = summary;
  const money = (minor: number) =>
    currency +
    ' ' +
    formatCurrency(fromStripeMinorUnits(minor, currency), currency);
  const [input, setInput] = useState('');
  const [request, setRequest] = useState<Request>();
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  if (summary.review)
    return <p role="status">旧支付或累计退款缺少逐笔凭据，请人工核对。</p>;
  const submit = async (body: Request) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (res.status >= 500) throw Error();
        setError(json.message || '无法退款，请核对权限与金额');
        return;
      }
      toast.info(
        (
          {
            SUCCEEDED: '退款成功',
            PENDING: '已登记，等待渠道核对',
            FAILED: '渠道确认退款失败',
          } as Record<string, string>
        )[json.data.state],
      );
      setRequest(undefined);
      setUncertain(false);
      setInput('');
      await refresh();
    } catch {
      setUncertain(true);
      setError('结果未知，请用同一编号查询，不要重新申请。');
    } finally {
      setBusy(false);
    }
  };
  const amount = Number(input);
  return (
    <div className="space-y-3 text-sm">
      <p>已退 {money(refundedAmount)}</p>
      <p>在途 {money(inFlight)}</p>
      <p>可退 {money(available)}</p>
      {operations.map(row => (
        <div className="border-t pt-2 break-all" key={row.id}>
          {row.id} · {money(row.amount)} ·{' '}
          {{ PENDING: '在途', FAILED: '失败', SUCCEEDED: '已退' }[row.state]}
          {row.state === 'PENDING' && (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() =>
                submit({
                  operationId: row.id,
                  returnId: row.returnId,
                  amount: row.fullBalance
                    ? undefined
                    : fromStripeMinorUnits(row.amount, currency),
                  reason: row.reason,
                })
              }
            >
              查询此笔
            </Button>
          )}
        </div>
      ))}
      {available > 0 &&
        (request ? (
          <div className="space-y-2 break-all">
            <p>
              操作编号 {request.operationId} ·{' '}
              {request.returnId ?? '独立订单退款'}
            </p>
            <Button disabled={busy} onClick={() => submit(request)}>
              {uncertain
                ? '同号重试'
                : `确认退款 ${money(toStripeMinorUnits(request.amount!, currency))}`}
            </Button>
            {!uncertain && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setRequest(undefined);
                  setError('');
                }}
              >
                返回修改
              </Button>
            )}
          </div>
        ) : (
          <form
            className="space-y-2"
            onSubmit={e => {
              e.preventDefault();
              if (
                !isStripeAmount(amount, currency) ||
                amount <= 0 ||
                toStripeMinorUnits(amount, currency) > available
              ) {
                setError('请核对金额精度与可退余额');
                return;
              }
              setError('');
              setRequest({
                amount,
                operationId: crypto.randomUUID(),
                returnId:
                  String(new FormData(e.currentTarget).get('returnId') ?? '') ||
                  undefined,
              });
            }}
          >
            {claims.length > 0 && (
              <label>
                关联退货（仅已收退件）
                <select
                  name="returnId"
                  className="block w-full rounded border p-2"
                >
                  <option value="">独立订单退款</option>
                  {claims
                    .filter(
                      c =>
                        c.kind === 'RETURN' &&
                        ['RECEIVED', 'DISPOSED'].includes(c.stage),
                    )
                    .map(c => (
                      <option key={c.id} value={c.id}>
                        {c.id} × {c.quantity}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label>
              退款金额 {currency}
              <input
                className="mt-1 block w-full max-w-64 rounded border p-2"
                required
                inputMode="decimal"
                pattern="[0-9]+([.][0-9]+)?"
                value={input}
                onChange={e => setInput(e.target.value)}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() =>
                setInput(String(fromStripeMinorUnits(available, currency)))
              }
            >
              填入全部余额
            </Button>
            <Button type="submit" disabled={busy}>
              核对退款
            </Button>
          </form>
        ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
