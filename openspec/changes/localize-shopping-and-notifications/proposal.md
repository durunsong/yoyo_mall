# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#155 E5 贯通购物流程与订单通知的语言](https://github.com/durunsong/yoyo_mall/issues/155) · `YO-L10N-V1-E5` · `main`

## Why

现有购物文案与订单消息可复用语言偏好和交易语言快照，但模板和组件存在中英二选一。

## What Changes

用语言包覆盖按钮、校验失败、状态、退换和支付回跳；在翻译中心登记可编辑的通知标题、正文和变量，按已发布模板渲染。沿用通知偏好→交易语言→可用默认规则，金额、日期与业务编号在发送时填入，保留历史快照。

**边界与兼容：** 不改变订单状态机、库存、收款、退款或重新生成历史邮件。不向翻译服务发送真实订单、地址、个人资料或已渲染消息。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `order-communication-language`: 让购物界面使用当前语言的有效文案，并按通知偏好、交易语言和可用默认语顺序选择已发布通知模板，保留历史快照。

## Impact

商城注册/登录、商品、`/cart`、`/checkout`、`/checkout/success`、`/account/orders/[id]`、`/account/notifications`、`src/lib/server/order-messages.ts`、`src/lib/email-templates.ts`、翻译中心。

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#6](https://github.com/durunsong/yoyo_mall/issues/6)、[#63](https://github.com/durunsong/yoyo_mall/issues/63)、[#67](https://github.com/durunsong/yoyo_mall/issues/67)、[#69](https://github.com/durunsong/yoyo_mall/issues/69)、[#70](https://github.com/durunsong/yoyo_mall/issues/70)、[#92](https://github.com/durunsong/yoyo_mall/issues/92)。
