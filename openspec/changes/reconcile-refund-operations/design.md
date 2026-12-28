# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#21 按独立退款操作核对部分退款与全退](https://github.com/durunsong/yoyo_mall/issues/21) · `main` / D · `YO-SHOP-29a464d-19`

**入口、数据与操作**：在 /admin/orders/[id] 选择测试实收 USD 100 订单，两次独立退 20，重试第一笔，剩余再全退；模拟并发、渠道超时、本地写入失败及乱序通知。

**代码边界**：src/app/admin/orders/[id]/page.tsx、src/app/api/admin/orders/[id]/refund、src/lib/payments/refund.ts、src/lib/stripe.ts、支付 webhook、Payment。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让运营区分新退款与同笔重试，按原币核对成功、在途和剩余金额，避免并发或通知顺序改变可退额。

**Non-Goals:** 自动退货入库、直接手改退款终态或自动重做未知结果的资金操作。

## Decisions

1. **独立操作与同笔重试**：用明确确认表单代替弹框，提交前为本次操作固定业务编号，服务端校验权限并持久化唯一操作；渠道幂等按该编号而非金额，重试同号必须核对输入。

2. **可退余额**：以 #3 最小单位扩展 getRefundMinorUnits，按支付串行校验实收减成功减在途，同事务占额后再调用渠道；超时保留占用，先按操作查单，不确定不重发。

3. **通知与全退**：响应和 webhook 按渠道退款 ID 与业务号归并，同事务重算成功累计和全退状态；charge.refunded 缺明细先查渠道，不把累计通知直接叠加，保留原始实收和时间。

4. **事件归期**：保存每笔成功退款的原币金额和实际成功事件时间；重试不覆盖，历史日期缺失时单列待核对，供 #25 按期核算。

## Risks / Trade-offs

旧 metadata 累计值未必有明细 → 只读核对来源并与新流水划清边界，缺依据暂停相关退款。先加兼容记录再启用，回退停新申请、保留通知、查单和已提交凭据。

## Verification

在隔离库运行 refund、后台表单、退款路由和 webhook 测试，模拟并发、超时、先通知和后通知、本地提交失败；与 #20 共用入口回归支付事件未受影响。

验收依据（[#21](https://github.com/durunsong/yoyo_mall/issues/21)）：

- **AC1** 两次独立退款对应两笔渠道记录，成功累计 40，重复第一笔不增加，可退 60；成功退完才标已退款。
- **AC2** 超过可退额、零额和无效精度拒绝；在途、失败可区分，渠道结果未知先查单再重试，不重复外部操作。
- **AC3** 并发累计不超实收；回调先后顺序不改变结果，旧记录不重复入账；测试核对原币最小单位、按钮与订单状态。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
