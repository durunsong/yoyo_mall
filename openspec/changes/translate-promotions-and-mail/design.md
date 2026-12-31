# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#154 E4 翻译活动、优惠券与营销邮件文案](https://github.com/durunsong/yoyo_mall/issues/154) · `YO-L10N-V1-E4` · `main`

## Context

已有市场促销、优惠券和邮件预览审批，但翻译清单与编辑器没有统一的动态语言处理。

改动入口与消费方：`/admin/promotions`、`/admin/newsletter` → `/admin/email`、`/api/admin/promotions`、`/api/admin/email/send`、`src/lib/email/campaign-template.ts`、`server/campaigns.ts`。

直接前置：[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 让活动、券说明和营销邮件使用已确认的本地化模板，翻译不触发发送，也不改变折扣或订阅资格。契约：[localized-campaign-delivery](specs/localized-campaign-delivery/spec.md)、[market-promotion-eligibility](specs/market-promotion-eligibility/spec.md)。

**非目标与兼容：** 不修改优惠计算、使用资格、券码、有效期、订阅状态和受众；不外发收件人或退订标识，翻译发布不触发群发。

## Decisions

翻译模板而非填入个人信息后的成品。核准版本确定后由投递端替换变量；发送前重新检查模板审批、优惠承诺、订阅、退订状态与原有去重键。

注册活动标题、优惠说明、券文案、邮件主题及模板正文，复用同页翻译、变量保护、人工修订和版本预览。按有效语言选择已批模板并填充业务数据；涉及优惠承诺须人工确认，发送仍走既有合规审核。

## Risks / Trade-offs

模板更新沿用旧审批或误投递 → 审批绑定模板修订，变量不齐阻止使用。翻译流程与发送操作隔离，测试只使用隔离收件箱。

## Migration Plan

沿用旧活动和发送历史，D4 只生成候选。异常时停用新模板，回到有效已批版或阻断投递，不重放历史发送。

## Verification

- **真实入口：** `/admin/promotions` 和 `/admin/email` → 预览/审核；`/{locale}/deals` → `/cart`；隔离邮件收件箱。
- **前置数据：** 中英已投放活动、已订阅的日语合成受众、已退订用户、带金额/日期/退订占位的邮件模板。
- **操作：** 新增日语、修订活动和邮件，预览后分别审批；切语查看同券折扣，模拟变量缺失、过期和退订，再用测试投递器验证。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only promotions audiences mail`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 活动和券文案随语言，切换前后优惠金额和资格不变，未到时间或禁售市场不投放。
- **AC2** 模板变量被破坏、未审或翻译后旧审批失效时阻断；未订阅或已退订不发送，合法样本仅投递一次。
- **AC3** 历史活动可补译，翻译请求与日志无受众资料，模板修改不重写旧发送记录；不发真实营销邮件。
