'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
export type ShipmentView = {
  id: string;
  carrier?: string;
  trackingNumber?: string;
  notification?: string;
  shippedAt?: string;
};
type Props = {
  order: {
    id: string;
    status: string;
    shipments: ShipmentView[];
    mail?: { id: string; message: string; emailState: string }[];
    payment?: { status: string } | null;
    actions: {
      id: string;
      operator: string;
      result: string;
      reason: string;
      createdAt: string;
    }[];
  };
  refresh: () => Promise<void>;
};
export function Fulfillment({ order, refresh }: Props) {
  const [busy, setBusy] = useState(false);
  const [request, setRequest] = useState<Record<string, string>>();
  const action = (
    { CONFIRMED: 'PREPARE', PROCESSING: 'SHIP', SHIPPED: 'DELIVER' } as Record<
      string,
      string
    >
  )[order.status];
  const label = (
    { PREPARE: '开始备货', SHIP: '登记发货', DELIVER: '确认送达' } as Record<
      string,
      string
    >
  )[action];
  async function send(input: Record<string, string>) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || '请核对订单操作');
        return;
      }
      if (json.data.notification === 'FAILED')
        toast.error('订单状态已保留，通知未送达');
      else toast.success('操作已记录');
      await refresh();
    } catch {
      toast.error('结果待核对，重试将使用原编号');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      id="fulfillment"
      className="my-5 space-y-3 rounded-xl border p-5 text-sm"
    >
      <h2 className="text-lg font-semibold">履约记录</h2>
      {order.shipments.map(row => (
        <div className="flex flex-wrap items-center gap-3" key={row.id}>
          <span>
            {row.carrier} · {row.trackingNumber || '暂无单号'}{' '}
            {row.shippedAt && new Date(row.shippedAt).toLocaleString()}
          </span>
          {row.notification && (
            <span>
              通知：
              {
                (
                  {
                    FAILED: '失败',
                    PENDING: '待发送',
                    SENDING: '待核对',
                    SENT: '已发送',
                  } as Record<string, string>
                )[row.notification]
              }
            </span>
          )}
          {['PENDING', 'FAILED'].includes(row.notification ?? '') && (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => send({ action: 'NOTIFY', shipmentId: row.id })}
            >
              重试发货通知
            </Button>
          )}
        </div>
      ))}
      {order.mail?.map(row => (
        <div key={row.id} className="flex flex-wrap items-center gap-2">
          <span>
            {row.message} ·{' '}
            {
              (
                {
                  PENDING: '待发送',
                  FAILED: '发送失败',
                  SENDING: '待核对',
                  SENT: '已发送',
                } as Record<string, string>
              )[row.emailState]
            }
          </span>
          {['PENDING', 'FAILED'].includes(row.emailState) && (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => send({ action: 'RETRY_MAIL', messageId: row.id })}
            >
              重试邮件
            </Button>
          )}
        </div>
      ))}
      {order.actions.map(row => (
        <p key={row.id} className="break-all">
          {new Date(row.createdAt).toLocaleString()} · {row.operator} ·{' '}
          {row.reason} → {row.result}
        </p>
      ))}
      {action && order.payment?.status === 'COMPLETED' && (
        <form
          className="grid gap-3 md:grid-cols-3"
          onSubmit={e => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            setRequest({
              action,
              operationId: crypto.randomUUID(),
              reason: String(form.get('reason')),
              ...(action === 'SHIP'
                ? {
                    carrier: String(form.get('carrier')),
                    trackingNumber: String(form.get('trackingNumber')),
                  }
                : {}),
            });
          }}
        >
          {action === 'SHIP' && (
            <>
              <label>
                承运商
                <Input
                  required
                  name="carrier"
                  maxLength={120}
                  disabled={!!request}
                />
              </label>
              <label>
                跟踪号
                <Input
                  required
                  name="trackingNumber"
                  maxLength={120}
                  disabled={!!request}
                />
              </label>
            </>
          )}
          <label>
            操作依据
            <Input
              required
              name="reason"
              disabled={!!request}
              maxLength={500}
            />
          </label>
          {request ? (
            <div className="col-span-full flex gap-2">
              <Button
                type="button"
                disabled={busy}
                onClick={() => send(request)}
              >
                确认执行：{label}
              </Button>
              <Button
                type="button"
                disabled={busy}
                variant="outline"
                onClick={() => setRequest(undefined)}
              >
                返回核对
              </Button>
            </div>
          ) : (
            <Button className="self-end" type="submit">
              {label}
            </Button>
          )}
        </form>
      )}
    </section>
  );
}
