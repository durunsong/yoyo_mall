# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#87 维护客户分组与订阅受众](https://github.com/durunsong/yoyo_mall/issues/87) · `main` · E6（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E6`

## Why

后台已能管理用户与订阅者；收件人筛选需要把客户分组、语言偏好与订阅状态分开。

## What Changes

- 按明确维护的标签、语言和市场筛选客户并预览受众，区分会员和订阅者；保存可复用分组。发送前按真实订阅状态求交并去重，记录授权操作与受众数量。
- 范围边界：有账号不代表同意营销；不推断敏感标签，不把停用、未验证或退订者重新加入，不在本项发信。

## Capabilities

### New Capabilities

- `marketing-audiences`：客户分组与订阅许可，见[行为与场景](specs/marketing-audiences/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/users、/admin/newsletter、/api/admin/newsletter/subscribers、/api/admin/email/recipients、NewsletterSubscriber、UserProfile。
- 直接前置：[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)、[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
