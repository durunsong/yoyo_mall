# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#144 C2 让翻译任务脱离浏览器可靠执行](https://github.com/durunsong/yoyo_mall/issues/144) · `YO-L10N-V1-C2` · `main`

## Context

后台 DraftActions 截取前 30 项后由浏览器逐项 run；关页后没有可靠的服务端执行与恢复。已有 TranslationTask 可复用。

改动入口与消费方：`src/app/admin/translations/draft-actions.tsx`、`/api/admin/translations/tasks`、`src/lib/server/translation-drafts.ts`、Prisma `TranslationTask`、服务端定时或队列执行入口。

直接前置：[#143 C1](https://github.com/durunsong/yoyo_mall/issues/143) `connect-translation-providers`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 在浏览器关闭后持久执行全部合格任务，支持并发去重、暂停与故障恢复，不重复提交已完成或受理状态不明的调用。契约：[translation-job-execution](specs/translation-job-execution/spec.md)。

**非目标与兼容：** 不依赖单个长 HTTP 请求、内存队列或打开标签页；执行入口受限，旧任务可识别。外部已受理而回执不明时先核对，不能直接重试并产生重复费用，无法核对时保留人工处理。

## Decisions

扩展已有任务，保存业务去重键、尝试、租约持有者、到期时间和回执。通过受限触发器短批领取而非把请求挂到全部结束；仅当前有效租约可确认结果，写回前重新检查 B2。

采用持久任务和有界分批执行器，页面只提交与查状态。按资源/字段/源版本/目标语/策略去重，使用原子领取、租约、幂等结果、限次退避、优先级与暂停恢复；适配短时请求的部署方式。按服务限额分组并发，记录批次和用量；提供预算闸口给 C4。

## Risks / Trade-offs

领取后宕机 → 未发出者租约到期可重新领取；可能已被受理者先查回执，不能确认时进入人工核对，不通过租约超时直接重发。

## Migration Plan

增量迁移任务状态；历史成功项只读，旧未知项先核对。先部署独立执行入口再切换页面，回退时停止领取、排空或核实在途调用，保留去重记录。

## Verification

- **真实入口：** `/admin/translations` 提交 → 关闭浏览器 → 已配置服务端触发器按批处理 → 重开任务页核对。
- **前置数据：** 至少 65 个字段、两种目标语、两个并行执行器；含重复请求、限流项、人工锁和一个不确定回执。
- **操作：** 重复提交、关页、终止一个执行器并恢复；中途暂停、恢复、修改原文、重试失败项，检查任务表及替身调用日志。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog upgrade`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 关页仍完成所有有效分片，不止前 30 条；并发领取不重复，重启能续跑，已完成项不再次请求供应商或重复写回。
- **AC2** 暂停后不再领取新任务，失败退避有上限；过期/锁定结果不落已发布值，不确定外部调用不盲重发。
- **AC3** 受控触发验证未经授权不能执行；提供实际部署调度接入说明和独立进程重启测试，不能只模拟浏览器轮询。
