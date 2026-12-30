# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#81 审核发布并恢复翻译版本](https://github.com/durunsong/yoyo_mall/issues/81) · `main` · D3（四期 · AI 翻译与审核） · `YO-MARKETS-V1-D3`

## Why

已有单页保存和政策审批边界，AI 与人工批次需要可追溯的对照审核。

## What Changes

- 并排显示原文、线上译文、候选稿和字段差异；支持逐条及批量通过、驳回、预览、发布和版本恢复。按源版本与权限复核，更新对应资源缓存和覆盖率，政策仍需业务审批。
- 范围边界：只发布选中的语言和字段，不发布无关装修草稿；恢复生成新版本，不删除历史，不改历史订单。

## Capabilities

### New Capabilities

- `translation-release-review`：译文审核、发布与恢复，见[行为与场景](specs/translation-release-review/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：翻译中心、商品/页面编辑器、装修预览、src/lib/server/revalidate.ts、服务审批记录。
- 直接前置：[D2 #80 draft-protected-ai-translations](../2026-12-31-draft-protected-ai-translations/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
