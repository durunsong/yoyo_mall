# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#146 C4 管理翻译进度、重试与费用上限](https://github.com/durunsong/yoyo_mall/issues/146) · `YO-L10N-V1-C4` · `main`

## Why

已有批次历史与失败信息，但浏览器逐项执行无法统一管理长期任务、费用和优先级。

## What Changes

按语言/模块/批次展示总量、复用、待执行、运行、成功、过期、失败和可核实用量，支持暂停、继续、优先级、仅重试失败和定位。提交前显示范围与可得估算；支持日/月预算、并发额度和限流，领取前原子预留、回执后对账，达到限额自动暂停。

**边界与兼容：** 估算和实耗分列，计费单位及周期明确，无法估算不能展示为免费或绕过硬限；未知回执单列，费用账不混入商城交易账。不承诺固定翻译时长。

## Capabilities

### New Capabilities

- `translation-usage-control`: 让运营按批次查看任务和费用，原子限制并发与周期预算，仅重试可安全重试的失败项。

### Modified Capabilities

无。

## Impact

`/admin/translations`、`draft-actions.tsx`、任务查询和控制 API、服务端调度、用量记录与管理审计。

直接前置：[#144 C2](https://github.com/durunsong/yoyo_mall/issues/144) `run-durable-translation-jobs`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#78](https://github.com/durunsong/yoyo_mall/issues/78)、[#79](https://github.com/durunsong/yoyo_mall/issues/79)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)。
