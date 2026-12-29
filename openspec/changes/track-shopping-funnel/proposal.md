# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#26 记录从商品曝光到支付退款的购买漏斗](https://github.com/durunsong/yoyo_mall/issues/26) · `main` / F · `YO-SHOP-29a464d-24`

## Why

已有性能监测，未见覆盖商品曝光、选择、加购、报价和最终付款的统一业务事件。

## What Changes

- 定义曝光、浏览、选规格、加购成功、开始结算、报价确认、收款和退款事件；以会话、结算尝试、订单及退款业务编号分层去重，标注来源、设备、市场与币种。兼容无分析服务和拒绝跟踪的情况，不引入广告平台或采集收货及支付明细。
- 让运营从商品曝光、详情、规格、加购、开始结算和报价确认追到去重后的真实收款、退款，且跟踪失败绝不阻塞成交。
- 不包含：广告平台、采集收货和支付明细、把分析事件当成财务凭证。

## Capabilities

### New Capabilities

- `shopping-funnel`: 记录从商品曝光到支付退款的购买漏斗，详见[行为与场景](specs/shopping-funnel/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/lib/performance.ts、商品列表与详情、购物车、结算结果页、支付与退款确认入口。
- 直接前置：[#13 enable-variant-purchasing](../enable-variant-purchasing/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)、[#21 reconcile-refund-operations](../reconcile-refund-operations/proposal.md)、[#22 recover-checkout-payment-results](../recover-checkout-payment-results/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
