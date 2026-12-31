# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#150 D4 新增语言时批量补齐历史内容](https://github.com/durunsong/yoyo_mall/issues/150) · `YO-L10N-V1-D4` · `main`

## Why

已有翻译中心支持按语言盘点；用户不应为新增语种逐个打开历史商品，现有页面也不适合作为全量任务调度器。

## What Changes

新增语言时选择范围、来源语与自动追更，按模块和状态预估并分批建任务，优先关键界面与在售内容。支持只补缺失/过期、继续上次批次、定位修改，以及按稳定字段与源版本导出和导入人工译稿；固定包完成度和动态覆盖分开。 未配预制包时，允许从固定文案键集生成受保护的候选包，复用 A2 校验和版本发布；语言包不可在顾客打开页面时生成。

**边界与兼容：** 按已注册资源扩展，E 期每项负责登记自身字段并复跑；不重复翻已完成语言。不将停用、删除或不需要展示的草稿默认计入公开范围；导入只生成候选，不直接上线。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `translation-coverage`: 为新增语种预估并分批补齐历史资源，允许中断续跑和人工交换文件，不覆盖已审内容或把候选计入已发布覆盖率。

## Impact

`/admin/settings` 国际化管理、`/admin/translations`、清单扫描、翻译任务与审核、覆盖率统计、人工补录和文件交换。

直接前置：[#138 A2](https://github.com/durunsong/yoyo_mall/issues/138) `publish-runtime-language-packs`、[#140 B1](https://github.com/durunsong/yoyo_mall/issues/140) `inventory-draft-translation-fields`、[#146 C4](https://github.com/durunsong/yoyo_mall/issues/146) `control-translation-usage`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#57](https://github.com/durunsong/yoyo_mall/issues/57)、[#77](https://github.com/durunsong/yoyo_mall/issues/77)、[#79](https://github.com/durunsong/yoyo_mall/issues/79)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)。
