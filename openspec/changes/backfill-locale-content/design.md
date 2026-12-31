# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#150 D4 新增语言时批量补齐历史内容](https://github.com/durunsong/yoyo_mall/issues/150) · `YO-L10N-V1-D4` · `main`

## Context

已有翻译中心支持按语言盘点；用户不应为新增语种逐个打开历史商品，现有页面也不适合作为全量任务调度器。

改动入口与消费方：`/admin/settings` 国际化管理、`/admin/translations`、清单扫描、翻译任务与审核、覆盖率统计、人工补录和文件交换。

直接前置：[#138 A2](https://github.com/durunsong/yoyo_mall/issues/138) `publish-runtime-language-packs`、[#140 B1](https://github.com/durunsong/yoyo_mall/issues/140) `inventory-draft-translation-fields`、[#146 C4](https://github.com/durunsong/yoyo_mall/issues/146) `control-translation-usage`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 为新增语种预估并分批补齐历史资源，允许中断续跑和人工交换文件，不覆盖已审内容或把候选计入已发布覆盖率。契约：[translation-coverage](specs/translation-coverage/spec.md)。

**非目标与兼容：** 按已注册资源扩展，E 期每项负责登记自身字段并复跑；不重复翻已完成语言。不将停用、删除或不需要展示的草稿默认计入公开范围；导入只生成候选，不直接上线。

## Decisions

持久化选择范围和分页游标，逐页按稳定键、源版本及目标语交给既有任务管道；消费前再检查版本和锁，避免一次性装载全库。导入沿用相同校验，但不触发发布。

新增语言时选择范围、来源语与自动追更，按模块和状态预估并分批建任务，优先关键界面与在售内容。支持只补缺失/过期、继续上次批次、定位修改，以及按稳定字段与源版本导出和导入人工译稿；固定包完成度和动态覆盖分开。 未配预制包时，允许从固定文案键集生成受保护的候选包，复用 A2 校验和版本发布；语言包不可在顾客打开页面时生成。

## Risks / Trade-offs

长批次中原文更新或文件错行 → 过期行返回定位和原因，重新扫描最新缺口；无预制包时，从 A2 基准键集生成待补清单，普通键走候选或人工补录，组装后仍经 A2 校验和审批；固定包与动态分母分开展示，未知来源单列。

## Migration Plan

先对只读预估和旧统计做差异核对，再小批启动；暂停时保存游标和处理结果，撤回不合格候选不改变线上值。E1–E5 各自登记后需重跑本流程。

## Verification

- **真实入口：** `/admin/settings` → 新增日语并选择翻译范围 → `/admin/translations` → 历史补译、人工补录、检查进度。
- **前置数据：** 含重复词、人工锁、下架、旧来源不明和任务中途变更的历史商品；另有英语已完成、日语筹备。
- **操作：** 预估并启动，关页再恢复；在运行中修改商品，重跑补缺。停用生成服务后导出缺项，以一条过期和一条新译文导入。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only home catalog upgrade`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 无需逐品保存即可处理历史数据；仅目标语合格字段入列，已审、人工锁和其他语种均未覆盖，重复扫描不重复耗费。
- **AC2** 新旧修订不混用，文件错误或过期可定位到行并修正，导入无权发布或写非翻译字段。
- **AC3** 覆盖率区分已发布、候选、回退、失败与旧值待确认；中断续跑后总量可核对，未发布语种仍不可公开。
- **AC4** 以没有预制包的筹备语言演练缺键补译：普通键可生成或手填，关键键或变量不齐只可预览，全部校验并获批后才可公开。
