# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#88 按语言审核并发送营销邮件](https://github.com/durunsong/yoyo_mall/issues/88) · `main` · E7（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E7`

## Context

已有富文本编辑、收件人和日志；多市场活动要将翻译、受众、优惠链接与退订联动。见[提案](proposal.md)及[行为契约](specs/localized-campaign-delivery/spec.md)。

- 入口与影响面：/admin/email、/admin/newsletter、/api/admin/email/send、/api/admin/email/logs、/api/newsletter/unsubscribe、NewsletterCampaign、src/lib/email/compliance.ts。
- 直接前置：[E6 #87 segment-consenting-customers](../2026-12-31-segment-consenting-customers/proposal.md)、[E5 #86 target-market-promotions](../2026-12-31-target-market-promotions/proposal.md)、[D3 #81 review-translation-releases](../2026-12-31-review-translation-releases/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[publish-store-service-information](../../publish-store-service-information/proposal.md)（[#9](https://github.com/durunsong/yoyo_mall/issues/9)）、[track-shopping-funnel](../../track-shopping-funnel/proposal.md)（[#26](https://github.com/durunsong/yoyo_mall/issues/26)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 营销邮件审核与发送幂等。维护本地化通知模板和活动邮件，按已审核市场/语言预览主题、正文、变量、币种、落地页与退订入口；提交前再核验订阅。按活动和收件人幂等执行，失败分项重试，统计分语言结果。

**Non-Goals:** 交易通知与营销许可分离；仅用模拟邮件箱测试，不接新供应商、不真实群发，缺审版本禁止发送。

## Decisions

1. 绑定已审核模板版本、活动和目标语言，预检变量、落地页、交易币和退订链接。
2. 发送前复核许可，按活动及收件人去重，分项记录投递、未知、失败和重试，按语言汇总。
3. 超时不代表未送达，因此先查隔离邮箱与操作记录再决定是否补发，禁止以营销任务重试交易通知。

## Risks / Trade-offs

- [超时不代表未送达] → 以「模拟一封超时、一封明确失败后逐项核查重试」验证：成功件不重发，状态不明先核查，失败重试有独立结果和总数。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

选两语受众和已发布活动，在预览后退订一人，向隔离收件箱执行两次同一批次并模拟一封超时，再核对发送日志。

### Acceptance Criteria

1. 收件语种、币种、活动链接和退订入口正确；已退订、未审核与重复项均不发。
2. 成功件不重发，状态不明先核查，失败重试有独立结果和总数。
3. 缺变量或错误语言提示定位，不影响订单通知和原退订链路；日志访问受控。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
