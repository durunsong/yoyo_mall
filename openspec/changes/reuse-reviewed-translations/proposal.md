# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#142 B3 复用已审译文并保护品牌术语](https://github.com/durunsong/yoyo_mall/issues/142) · `YO-L10N-V1-B3` · `main`

## Why

保护器已有固定品牌示例和占位符掩码；缺少运营可维护词表和跨商品同语境的审核译文复用。

## What Changes

支持保留原文及指定译法；按来源语、目标语、语境、原文、保护片段和策略版本精确匹配已审记忆。先查人工锁与有效译文，再查词表和记忆，未命中才交给 C1；记录命中来源及失效原因。

**边界与兼容：** 不跨语境模糊套用，不复用驳回或未审核稿，不把品牌、SKU、尺码代码当普通词，复用结果仍走发布规则；词表调整不自动改线上。

## Capabilities

### New Capabilities

- `translation-memory`: 仅在同语境、同策略且保护片段匹配时复用已审译文；人工锁优先，术语变更不自动改写线上值。

### Modified Capabilities

无。

## Impact

`/admin/translations`（新增术语与记忆管理）、`src/lib/i18n/draft-protection.ts`、翻译候选和已审发布记录。

直接前置：[#140 B1](https://github.com/durunsong/yoyo_mall/issues/140) `inventory-draft-translation-fields`、[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#79](https://github.com/durunsong/yoyo_mall/issues/79)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)。
