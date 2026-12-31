# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#148 D2 按语言审核、发布和恢复有效译文](https://github.com/durunsong/yoyo_mall/issues/148) · `YO-L10N-V1-D2` · `main`

## Why

现有审核支持选择与恢复，但具体写回仍存在双语分支；商品直写发布、翻译中心和模块页须共享同一门禁。

## What Changes

集中校验权限、原文与候选版本、必填项、受保护片段及人工锁；按资源×语言明确可发布集合，预览差异、通过/驳回、发布及恢复。默认人工确认；仅显式允许的低风险内容可按配置校验后发布。高风险政策和支付承诺始终要求业务审批。提交后更新缓存、搜索和统计，失败可补偿。

**边界与兼容：** 翻译完成不等于发布；不能由通用接口绕过商品上架、装修版本或政策审核。保留当前可用版，关键事实变化不得展示失效承诺；未选语种和历史订单不变。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `translation-release-review`: 按资源与语言整组决定译文是否生效；审批、发布及恢复均检查有效修订，禁止通用操作越过业务审批。

## Impact

`src/lib/i18n/review.ts`、`src/lib/server/{translation-publish,revalidate}.ts`、`/api/admin/translations/review`、`/api/admin/catalog-translations`、审核面板与资源适配。

直接前置：[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`、[#145 C3](https://github.com/durunsong/yoyo_mall/issues/145) `enqueue-changed-translation-fields`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#57](https://github.com/durunsong/yoyo_mall/issues/57)、[#74](https://github.com/durunsong/yoyo_mall/issues/74)、[#78](https://github.com/durunsong/yoyo_mall/issues/78)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)。
