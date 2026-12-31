# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#141 B2 锁定人工译文并隔离过期结果](https://github.com/durunsong/yoyo_mall/issues/141) · `YO-L10N-V1-B2` · `main`

## Context

已有候选稿、审核决定和源版本校验，但重新生成、异步完成与商品页人工保存之间缺少跨入口的一致保护。

改动入口与消费方：Prisma `TranslationWork/TranslationDecision/CatalogTranslation`、`/api/admin/catalog-translations`、`/api/admin/translations/review`、`translation-drafts.ts`、`translation-publish.ts`。

直接前置：[#140 B1](https://github.com/durunsong/yoyo_mall/issues/140) `inventory-draft-translation-fields`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 在所有保存与写回入口保护人工修订，拒绝过时结果；确认、解锁和恢复都有独立且可追溯的记录。契约：[translation-release-review](specs/translation-release-review/spec.md)。

**非目标与兼容：** 不自动覆盖任何既有人工或来源不明值；只标记待确认。原文变更不删除旧版，关键内容过期由 D2 阻断。不重建历史订单。

## Decisions

比较源版本、候选修订和线上修订，在事务中条件写入并追加决定。不能用最后响应覆盖先前编辑；机器重译作为旁路候选，解锁本身不发布。

同一资源字段和目标语共享候选、发布、来源、锁定与版本检查；人工修改默认保护，明确授权解除后才能替换，重译先作独立候选。异步写回、批量操作和恢复时都复核源版本、人工版本和权限；保存和审计一起提交。

## Risks / Trade-offs

旧记录缺来源或两会话抢写 → 旧值先保护，冲突返回最新修订供对比；审计失败整笔回滚。

## Migration Plan

用增量字段兼容旧记录，旧值先标待确认；停用新写入口时保留锁和历史保护，恢复通过新决定而非倒写历史。

## Verification

- **真实入口：** `/admin/products?id={id}` 的翻译编辑器及 `/admin/translations` 审核面板；两个管理员会话。
- **前置数据：** 同商品英、日两语有已发布值，日语 AI 任务运行中，保留旧草稿和旧版修订号。
- **操作：** 运营改日语标题并锁定；另一会话提交旧稿，模拟迟到结果；再改原文、批量重译、显式解除锁定并重新确认。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog home upgrade`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 旧版本提交冲突可重新加载，不静默丢编辑；迟到任务、批量重译和重试不能覆盖人工内容，其他语言及字段不受影响。
- **AC2** 原文变更显示待确认而非已完成，人工确认绑定新版本；恢复创建新记录，可核对来源、操作者和时间。
- **AC3** 旧记录升级可保留和恢复，越权解锁/发布被拒，事务失败不留下半条决定；交付并发、升级与恢复测试。
