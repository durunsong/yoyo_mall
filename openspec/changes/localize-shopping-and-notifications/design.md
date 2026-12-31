# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#155 E5 贯通购物流程与订单通知的语言](https://github.com/durunsong/yoyo_mall/issues/155) · `YO-L10N-V1-E5` · `main`

## Context

现有购物文案与订单消息可复用语言偏好和交易语言快照，但模板和组件存在中英二选一。

改动入口与消费方：商城注册/登录、商品、`/cart`、`/checkout`、`/checkout/success`、`/account/orders/[id]`、`/account/notifications`、`src/lib/server/order-messages.ts`、`src/lib/email-templates.ts`、翻译中心。

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 让购物界面使用当前语言的有效文案，并按通知偏好、交易语言和可用默认语顺序选择已发布通知模板，保留历史快照。契约：[order-communication-language](specs/order-communication-language/spec.md)。

**非目标与兼容：** 不改变订单状态机、库存、收款、退款或重新生成历史邮件。不向翻译服务发送真实订单、地址、个人资料或已渲染消息。

## Decisions

购物界面读取当前语言包，订单行保留下单快照，通知按收件人偏好独立解析。只翻译含占位符的模板，不把订单或已渲染消息重新送译；沿用事件去重和独立重试。

用语言包覆盖按钮、校验失败、状态、退换和支付回跳；在翻译中心登记可编辑的通知标题、正文和变量，按已发布模板渲染。沿用通知偏好→交易语言→可用默认规则，金额、日期与业务编号在发送时填入，保留历史快照。

## Risks / Trade-offs

停用偏好语或缺少关键模板 → 仅取有效候选顺序中的已发布模板，变量或审批不全则阻断并记录原因，不改支付结果或重复发送。

## Migration Plan

先对照中英模板与历史订单，接入 D4 后切换新增语种。回退使用原有效模板及已有消息记录，不重发历史通知。

## Verification

- **真实入口：** `/admin/translations` → 通知模板（扩展）→ 商城加购、结算 → `/admin/orders/{id}` 履约 → 顾客订单详情及通知。
- **前置数据：** 语言偏好与交易语言不同的测试用户、既有英语订单、日语商品和模板、可模拟支付与邮件的隔离环境。
- **操作：** 修订并发布日语模板，切换购物语言、触发缺地址与支付失败后恢复下单；模拟发货、退款及停用偏好语言。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only locale guest history fulfillment refund`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 表单提示、按钮和结果页不漏内部键；交易金额、规格、地址、购物车不因换语重置，历史订单与通知不变。
- **AC2** 新通知按偏好和回退选择，变量完整且币种来自订单；关键模板缺失/未审不能发布，错误可追踪且不重复发送。
- **AC3** 在翻译服务关闭下完成浏览、结算与通知渲染，外呼增量为零；回归对应购物及通知用例。
