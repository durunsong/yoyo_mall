# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#145 C3 保存草稿后只翻译变化的字段](https://github.com/durunsong/yoyo_mall/issues/145) · `YO-L10N-V1-C3` · `main`

## Why

现有任务需手工选字段启动，业务保存与生成未联动，尚无统一的保存后增量触发。

## What Changes

提供保存后自动、显式一键、单字段/单语言重译和可选发布前补缺。以成功保存的原文快照为准，可靠记录准备意图，提交后异步展开；目标取 A1 筹备或已启用语言，排除源语、无变化、已锁、禁用及不需翻译字段。任务故障可补偿，不在保存事务中外呼。

**边界与兼容：** 不按键盘输入触发，不在顾客请求触发，不因生成而上架。只改图片文件、价格、库存、排序不触发；图片替代文本变化按文案处理。保留关闭自动、纯人工和旧保存接口。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `translation-drafting`: 在原文保存成功后按目标语异步准备变化字段，允许关闭自动准备及主动重译，不让保存或顾客请求等待翻译。

## Impact

`/api/products`、`/api/products/[id]`、商品保存和导入服务、字段清单、`/api/admin/translations/tasks`、持久触发记录；其他模块接入同一入口。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`、[#144 C2](https://github.com/durunsong/yoyo_mall/issues/144) `run-durable-translation-jobs`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#76](https://github.com/durunsong/yoyo_mall/issues/76)、[#77](https://github.com/durunsong/yoyo_mall/issues/77)、[#79](https://github.com/durunsong/yoyo_mall/issues/79)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)。
