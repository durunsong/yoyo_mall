# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#64 管理销售市场和可用币种](https://github.com/durunsong/yoyo_mall/issues/64) · `main` · B1（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B1`

## Why

后台默认货币有三个选项，MarketConfig 按国家存单币种，结算已有可配送目的地过滤；两者不能直接等同。

## What Changes

- 维护店铺基础币、启用市场、默认和允许的交易币种、语言、可售商品与分类限制。沿用现有市场 ID；将旧单币市场映射为仅原币。检查支付精度、配送和计价策略后才允许交易，草稿可预览。
- 范围边界：测试地区不表示批准开通；不擅改既有商品原币、政策或历史订单，未配置的组合不能仅凭前台选择开放。

## Capabilities

### New Capabilities

- `sales-market-eligibility`：市场准入与允许币种，见[行为与场景](specs/sales-market-eligibility/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/settings → 新增市场与币种管理；MarketConfig、ShippingZone、SystemSettings、src/lib/server/checkout-quote.ts::checkoutDestinations。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
