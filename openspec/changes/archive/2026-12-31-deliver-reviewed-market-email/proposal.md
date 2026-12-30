# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#88 按语言审核并发送营销邮件](https://github.com/durunsong/yoyo_mall/issues/88) · `main` · E7（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E7`

## Why

已有富文本编辑、收件人和日志；多市场活动要将翻译、受众、优惠链接与退订联动。

## What Changes

- 维护本地化通知模板和活动邮件，按已审核市场/语言预览主题、正文、变量、币种、落地页与退订入口；提交前再核验订阅。按活动和收件人幂等执行，失败分项重试，统计分语言结果。
- 范围边界：交易通知与营销许可分离；仅用模拟邮件箱测试，不接新供应商、不真实群发，缺审版本禁止发送。

## Capabilities

### New Capabilities

- `localized-campaign-delivery`：营销邮件审核与发送幂等，见[行为与场景](specs/localized-campaign-delivery/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/email、/admin/newsletter、/api/admin/email/send、/api/admin/email/logs、/api/newsletter/unsubscribe、NewsletterCampaign、src/lib/email/compliance.ts。
- 直接前置：[E6 #87 segment-consenting-customers](../2026-12-31-segment-consenting-customers/proposal.md)、[E5 #86 target-market-promotions](../2026-12-31-target-market-promotions/proposal.md)、[D3 #81 review-translation-releases](../2026-12-31-review-translation-releases/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
