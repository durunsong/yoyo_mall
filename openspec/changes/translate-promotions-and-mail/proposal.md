# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#154 E4 翻译活动、优惠券与营销邮件文案](https://github.com/durunsong/yoyo_mall/issues/154) · `YO-L10N-V1-E4` · `main`

## Why

已有市场促销、优惠券和邮件预览审批，但翻译清单与编辑器没有统一的动态语言处理。

## What Changes

注册活动标题、优惠说明、券文案、邮件主题及模板正文，复用同页翻译、变量保护、人工修订和版本预览。按有效语言选择已批模板并填充业务数据；涉及优惠承诺须人工确认，发送仍走既有合规审核。

**边界与兼容：** 不修改优惠计算、使用资格、券码、有效期、订阅状态和受众；不外发收件人或退订标识，翻译发布不触发群发。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `localized-campaign-delivery`: 让活动、券说明和营销邮件使用已确认的本地化模板，翻译不触发发送，也不改变折扣或订阅资格。
- `market-promotion-eligibility`: 让已确认的多语优惠文案复用同一资格与计算结果。

## Impact

`/admin/promotions`、`/admin/newsletter` → `/admin/email`、`/api/admin/promotions`、`/api/admin/email/send`、`src/lib/email/campaign-template.ts`、`server/campaigns.ts`。

直接前置：[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#86](https://github.com/durunsong/yoyo_mall/issues/86)、[#87](https://github.com/durunsong/yoyo_mall/issues/87)、[#88](https://github.com/durunsong/yoyo_mall/issues/88)。
