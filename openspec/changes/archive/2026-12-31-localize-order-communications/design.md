# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#63 贯通购物与订单消息语言](https://github.com/durunsong/yoyo_mall/issues/63) · `main` · A7（一期 · 动态内容双语化） · `YO-MARKETS-V1-A7`

## Context

目录之外还存在购物车缓存、历史订单行快照、状态提示和邮件模板；当前页面语言不能代表异步收件人语言。见[提案](proposal.md)及[行为契约](specs/order-communication-language/spec.md)。

- 入口与影响面：/cart、/checkout、/account/orders、/account/notifications、/api/cart、/api/wishlist、src/lib/email-templates.ts、UserNotification、OrderItem。
- 直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[merge-guest-cart-on-login](../../merge-guest-cart-on-login/proposal.md)（[#12](https://github.com/durunsong/yoyo_mall/issues/12)）、[complete-order-history](../../complete-order-history/proposal.md)（[#19](https://github.com/durunsong/yoyo_mall/issues/19)）、[recover-checkout-payment-results](../../recover-checkout-payment-results/proposal.md)（[#22](https://github.com/durunsong/yoyo_mall/issues/22)）、[enforce-order-fulfillment-actions](../../enforce-order-fulfillment-actions/proposal.md)（[#24](https://github.com/durunsong/yoyo_mall/issues/24)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 购物行与订单消息语言。以稳定行标识刷新购物车、心愿单、优惠和结算提示。建单保存交易语言及当时商品文案；异步支付、发货、退款的站内信与邮件使用收件人明确偏好或交易语言并有受控回退。历史事实和状态标签分开渲染。

**Non-Goals:** 不翻译客户地址、用户评论、单号及 SKU，不因翻译重发业务事件；旧单沿用原快照，测试不外发邮件。

## Decisions

1. 按商品和规格 ID 更新实时行文案，建单同时冻结交易语言、商品及规格显示快照。
2. 为站内信和邮件按收件偏好、交易语言及受控回退选模板，复用业务事件键区分发送与重试。
3. 拿当前请求语言发异步通知会串用户，因此按收件人隔离缓存并把发送状态与订单状态分开。

## Risks / Trade-offs

- [拿当前请求语言发异步通知会串用户] → 以「变更偏好后重放支付、发货、退款通知并模拟发送失败」验证：通知与模板选用明确语种，变量齐全；回调重放不重复通知，发送失败可独立重试。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

游客选择规格加购，切语言并登录合并；从 /checkout 建测试订单，切换偏好后查看订单及模拟发货、退款邮件和通知。

### Acceptance Criteria

1. 同一行数量、规格、金额和登录态不变，购物车不残留旧语言缓存。
2. 通知与模板选用明确语种，变量齐全；回调重放不重复通知，发送失败可独立重试。
3. 缺翻译和旧单可读；切换或登出账号不继承他人偏好，历史快照和实收不变。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
