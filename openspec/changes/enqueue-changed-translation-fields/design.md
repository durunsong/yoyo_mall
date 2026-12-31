# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#145 C3 保存草稿后只翻译变化的字段](https://github.com/durunsong/yoyo_mall/issues/145) · `YO-L10N-V1-C3` · `main`

## Context

现有任务需手工选字段启动，业务保存与生成未联动，尚无统一的保存后增量触发。

改动入口与消费方：`/api/products`、`/api/products/[id]`、商品保存和导入服务、字段清单、`/api/admin/translations/tasks`、持久触发记录；其他模块接入同一入口。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`、[#144 C2](https://github.com/durunsong/yoyo_mall/issues/144) `run-durable-translation-jobs`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 在原文保存成功后按目标语异步准备变化字段，允许关闭自动准备及主动重译，不让保存或顾客请求等待翻译。契约：[translation-drafting](specs/translation-drafting/spec.md)。

**非目标与兼容：** 不按键盘输入触发，不在顾客请求触发，不因生成而上架。只改图片文件、价格、库存、排序不触发；图片替代文本变化按文案处理。保留关闭自动、纯人工和旧保存接口。

## Decisions

在原文事务内记录可恢复的准备意图，提交后由执行器展开字段差异。以业务版本去重自动准备；主动重译另带操作标识，重放沿用该标识，不把每次网络重试当新版本。

提供保存后自动、显式一键、单字段/单语言重译和可选发布前补缺。以成功保存的原文快照为准，可靠记录准备意图，提交后异步展开；目标取 A1 筹备或已启用语言，排除源语、无变化、已锁、禁用及不需翻译字段。任务故障可补偿，不在保存事务中外呼。

## Risks / Trade-offs

保存成功但调度中断 → 枚举未处理意图补偿，写回前再核源版本和锁。新建或在售品改稿必须落到非公开快照，不沿用上架默认值。

## Migration Plan

先启用意图落盘和幂等消费，再接保存、导入与复制；回退时关闭自动展开，保留已提交意图和处理游标供恢复，不回滚商品。

## Verification

- **真实入口：** `/admin/products` → 新建/编辑 → 保存草稿；`/api/products` 创建与按 ID 修改；批量导入和复制沿用既有提交入口。
- **前置数据：** 中文源品、英语与日语目标、两个复用英语的市场、停用法语；翻译服务故意挂起。
- **操作：** 保存后继续编辑库存；再保存相同内容、只改描述、回滚一次失败保存、重复提交一键请求并切断调度再恢复。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog legacy visibility`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 阻塞替身未响应时保存已返回、草稿可重开；失败保存不产生幽灵任务，成功后调度失败可查可恢复。
- **AC2** 只改描述时每个符合条件的目标语只准备该字段一次，非文案变化零任务；禁用后手工编辑仍可用。
- **AC3** 显式重译区分主动新版本与请求重放，不能覆盖人工锁；任务晚到不覆盖较新源版本。批量导入/复制不继承原商品任务状态。
