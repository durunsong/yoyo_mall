# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#63 贯通购物与订单消息语言](https://github.com/durunsong/yoyo_mall/issues/63) · `main` · A7（一期 · 动态内容双语化） · `YO-MARKETS-V1-A7`

## Why

目录之外还存在购物车缓存、历史订单行快照、状态提示和邮件模板；当前页面语言不能代表异步收件人语言。

## What Changes

- 以稳定行标识刷新购物车、心愿单、优惠和结算提示。建单保存交易语言及当时商品文案；异步支付、发货、退款的站内信与邮件使用收件人明确偏好或交易语言并有受控回退。历史事实和状态标签分开渲染。
- 范围边界：不翻译客户地址、用户评论、单号及 SKU，不因翻译重发业务事件；旧单沿用原快照，测试不外发邮件。

## Capabilities

### New Capabilities

- `order-communication-language`：购物行与订单消息语言，见[行为与场景](specs/order-communication-language/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/cart、/checkout、/account/orders、/account/notifications、/api/cart、/api/wishlist、src/lib/email-templates.ts、UserNotification、OrderItem。
- 直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
