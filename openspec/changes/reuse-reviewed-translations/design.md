# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#142 B3 复用已审译文并保护品牌术语](https://github.com/durunsong/yoyo_mall/issues/142) · `YO-L10N-V1-B3` · `main`

## Context

保护器已有固定品牌示例和占位符掩码；缺少运营可维护词表和跨商品同语境的审核译文复用。

改动入口与消费方：`/admin/translations`（新增术语与记忆管理）、`src/lib/i18n/draft-protection.ts`、翻译候选和已审发布记录。

直接前置：[#140 B1](https://github.com/durunsong/yoyo_mall/issues/140) `inventory-draft-translation-fields`、[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 仅在同语境、同策略且保护片段匹配时复用已审译文；人工锁优先，术语变更不自动改写线上值。契约：[translation-memory](specs/translation-memory/spec.md)。

**非目标与兼容：** 不跨语境模糊套用，不复用驳回或未审核稿，不把品牌、SKU、尺码代码当普通词，复用结果仍走发布规则；词表调整不自动改线上。

## Decisions

使用语种对、语境、原文、保护片段与策略版本做精确匹配，不使用近似搜索。只从有效审核结果建立记忆；命中仍须校验还原后的结构及术语。

支持保留原文及指定译法；按来源语、目标语、语境、原文、保护片段和策略版本精确匹配已审记忆。先查人工锁与有效译文，再查词表和记忆，未命中才交给 C1；记录命中来源及失效原因。

## Risks / Trade-offs

同词异义或词表冲突 → 解释未命中原因，冲突项停止生成并定位规则，不静默采用其中一条。

## Migration Plan

从可证明通过审核的记录建立索引，保留既有固定保护规则；异常时停用新增词表或记忆读取，不重写已发布译文。

## Verification

- **真实入口：** `/admin/translations` → 术语/记忆 → 在 `/admin/products` 的颜色及名称字段预检。
- **前置数据：** 两个商品有相同颜色“黑色”和已审英语译法；另有同词不同含义、不同语言、品牌、SKU、变量和 HTML。
- **操作：** 添加保留词及指定译法，生成多项候选；修改术语后重新检查，提交缺变量或改型号的候选。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog home`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 同语境已审内容直接命中，外呼计数为零；不同语境、语言、参数或失效版本不误复用。
- **AC2** 品牌、型号、链接、富文本结构和变量正确还原，术语冲突可定位；篡改、漏项不得成为可发布稿。
- **AC3** 词表可修改、停用和审计；人工锁优先，记忆失效后仅提示重新准备，旧线上译文保持可追溯。
