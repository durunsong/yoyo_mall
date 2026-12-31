# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#146 C4 管理翻译进度、重试与费用上限](https://github.com/durunsong/yoyo_mall/issues/146) · `YO-L10N-V1-C4` · `main`

## Context

已有批次历史与失败信息，但浏览器逐项执行无法统一管理长期任务、费用和优先级。

改动入口与消费方：`/admin/translations`、`draft-actions.tsx`、任务查询和控制 API、服务端调度、用量记录与管理审计。

直接前置：[#144 C2](https://github.com/durunsong/yoyo_mall/issues/144) `run-durable-translation-jobs`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 让运营按批次查看任务和费用，原子限制并发与周期预算，仅重试可安全重试的失败项。契约：[translation-usage-control](specs/translation-usage-control/spec.md)。

**非目标与兼容：** 估算和实耗分列，计费单位及周期明确，无法估算不能展示为免费或绕过硬限；未知回执单列，费用账不混入商城交易账。不承诺固定翻译时长。

## Decisions

对同一预算周期和计费单位一起检查实耗与未结预留，在 C2 领取前原子预留。用唯一调用回执结算，不从页面进度反推费用；周期、时区、单位及可核实费率显式记录，不自行假定汇率。

按语言/模块/批次展示总量、复用、待执行、运行、成功、过期、失败和可核实用量，支持暂停、继续、优先级、仅重试失败和定位。提交前显示范围与可得估算；支持日/月预算、并发额度和限流，领取前原子预留、回执后对账，达到限额自动暂停。

## Risks / Trade-offs

并发穿透预算或跨周期漏账 → 缺硬限所需上界时停止外呼；未知回执保留待核对预留并关联原周期，不能清零后重发。

## Migration Plan

旧任务缺计费证据时显示未知。先验证测试额度与对账再开放控制；异常暂停领取并保留账与预留，禁止退回无预算检查的付费执行。

## Verification

- **真实入口：** `/admin/translations` → 任务/设置（扩展）→ 预估、启动、暂停、恢复、重试与详情。
- **前置数据：** 两批并发任务共用小额测试预算，含记忆命中、已完成、超时、被锁、重放和未知计费用量。
- **操作：** 查看预估，运行至预算不足，切换会话后检查明细；调整测试预算，恢复并仅重试可重试项。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog home`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 并发不能超预留上限，额度耗尽停止新增外呼；重复回执不重复计数，未知费用可追踪，日/月边界有自动化测试。
- **AC2** 切换会话、刷新后状态及各分类数量与后端一致，能定位失败原因并单项重试；已成功项不重跑。
- **AC3** 无权限用户不能改预算或操作批次，敏感设置有审计；任务长时间停滞明确提示，不伪报完成。
