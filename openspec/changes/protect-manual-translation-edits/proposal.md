# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#141 B2 锁定人工译文并隔离过期结果](https://github.com/durunsong/yoyo_mall/issues/141) · `YO-L10N-V1-B2` · `main`

## Why

已有候选稿、审核决定和源版本校验，但重新生成、异步完成与商品页人工保存之间缺少跨入口的一致保护。

## What Changes

同一资源字段和目标语共享候选、发布、来源、锁定与版本检查；人工修改默认保护，明确授权解除后才能替换，重译先作独立候选。异步写回、批量操作和恢复时都复核源版本、人工版本和权限；保存和审计一起提交。

**边界与兼容：** 不自动覆盖任何既有人工或来源不明值；只标记待确认。原文变更不删除旧版，关键内容过期由 D2 阻断。不重建历史订单。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `translation-release-review`: 在所有保存与写回入口保护人工修订，拒绝过时结果；确认、解锁和恢复都有独立且可追溯的记录。

## Impact

Prisma `TranslationWork/TranslationDecision/CatalogTranslation`、`/api/admin/catalog-translations`、`/api/admin/translations/review`、`translation-drafts.ts`、`translation-publish.ts`。

直接前置：[#140 B1](https://github.com/durunsong/yoyo_mall/issues/140) `inventory-draft-translation-fields`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#58](https://github.com/durunsong/yoyo_mall/issues/58)、[#78](https://github.com/durunsong/yoyo_mall/issues/78)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)。
