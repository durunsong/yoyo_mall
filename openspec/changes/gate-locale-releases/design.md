# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#148 D2 按语言审核、发布和恢复有效译文](https://github.com/durunsong/yoyo_mall/issues/148) · `YO-L10N-V1-D2` · `main`

## Context

现有审核支持选择与恢复，但具体写回仍存在双语分支；商品直写发布、翻译中心和模块页须共享同一门禁。

改动入口与消费方：`src/lib/i18n/review.ts`、`src/lib/server/{translation-publish,revalidate}.ts`、`/api/admin/translations/review`、`/api/admin/catalog-translations`、审核面板与资源适配。

直接前置：[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`、[#145 C3](https://github.com/durunsong/yoyo_mall/issues/145) `enqueue-changed-translation-fields`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 按资源与语言整组决定译文是否生效；审批、发布及恢复均检查有效修订，禁止通用操作越过业务审批。契约：[translation-release-review](specs/translation-release-review/spec.md)。

**非目标与兼容：** 翻译完成不等于发布；不能由通用接口绕过商品上架、装修版本或政策审核。保留当前可用版，关键事实变化不得展示失效承诺；未选语种和历史订单不变。

## Decisions

每组在同一事务核对必填、保护片段、锁、权限及源和候选版本，记录决定和刷新意图。分组返回成功或具体拒绝原因，而非整批失败或逐字段半发布；提交后按决定标识幂等刷新。

集中校验权限、原文与候选版本、必填项、受保护片段及人工锁；按资源×语言明确可发布集合，预览差异、通过/驳回、发布及恢复。默认人工确认；仅显式允许的低风险内容可按配置校验后发布。高风险政策和支付承诺始终要求业务审批。提交后更新缓存、搜索和统计，失败可补偿。

## Risks / Trade-offs

缓存陈旧或政策承诺过时 → 关键版本失效时读取端拒绝旧承诺；刷新失败可重试且不重放发布，普通内容按有效旧版或既定规则回退。

## Migration Plan

先统一旧目录接口与审核入口的决策，再开放显式低风险规则。回滚关闭自动规则，选择仍符合审核的历史版本产生新决定，不能直接覆盖审计。

## Verification

- **真实入口：** `/admin/translations` → 待审核 → 预览/驳回/选择发布/恢复；从旧商品翻译接口提交同一组修订。
- **前置数据：** 商品英日两语、另一版本装修、待审政策，准备旧线上值、缺必填、过期、已驳回和有效稿。
- **操作：** 两会话改源文和批量发布；只发布日语有效组、模拟缓存刷新失败，恢复上版，再尝试绕过政策审核。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only home catalog support`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 同一资源语言组内必填不齐则整组不切换；独立组结果明确，成功项不因重试重复发布，失败项列出原因。
- **AC2** 草稿、未审敏感内容、过期或越权不能上线；仅已启用的低风险规则可自动通过，触发原因有记录。
- **AC3** 发布与恢复均可在全新会话确认可见值、覆盖率和历史，缓存失败可恢复；恢复生成新版本，审计包含操作者、来源和修订。
