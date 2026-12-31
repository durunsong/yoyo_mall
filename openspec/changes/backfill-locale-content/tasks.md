# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#150 D4 新增语言时批量补齐历史内容](https://github.com/durunsong/yoyo_mall/issues/150) · `YO-L10N-V1-D4` · `main`

直接前置：[#138 A2](https://github.com/durunsong/yoyo_mall/issues/138) `publish-runtime-language-packs`、[#140 B1](https://github.com/durunsong/yoyo_mall/issues/140) `inventory-draft-translation-fields`、[#146 C4](https://github.com/durunsong/yoyo_mall/issues/146) `control-translation-usage`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [ ] 1.1 准备可复用的隔离数据：含重复词、人工锁、下架、旧来源不明和任务中途变更的历史商品；另有英语已完成、日语筹备。验证基线可重复初始化。
- [ ] 1.2 先写并运行最小失败用例，断言「为新增语种预估并分批补齐历史资源，允许中断续跑和人工交换文件，不覆盖已审内容或把候选计入已发布覆盖率」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [ ] 2.1 接通语言设置与历史扫描范围、优先级和预估；确认旧英语、下架与已锁字段不重复入队。
- [ ] 2.2 实现分批游标、幂等续跑、追更和分状态统计；修改原文后验证过期隔离及分母一致。
- [ ] 2.3 支持人工导出、导入校验与行级纠错；验证越权列拒绝、有效行仅生成候选且未公开。
- [ ] 2.4 用无预制包的筹备语言验证缺键生成、手填、预览和获批发布；确认关键缺失或占位符不符时无法公开。
- [ ] 2.5 验证兼容与恢复：先对只读预估和旧统计做差异核对，再小批启动；暂停时保存游标和处理结果，撤回不合格候选不改变线上值。E1–E5 各自登记后需重跑本流程。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [ ] 3.1 实现 AC1 自动化：新增日语选范围，预估后关页、恢复并再次扫描。预期：无需逐品保存即可处理历史数据；仅目标语合格字段入列，已审、人工锁和其他语种均未覆盖，重复扫描不重复耗费。
- [ ] 3.2 实现 AC2 自动化：中途修改原文，关闭生成服务后导入过期和有效两行。预期：新旧修订不混用，文件错误或过期可定位到行并修正，导入无权发布或写非翻译字段。
- [ ] 3.3 实现 AC3 自动化：比较恢复前后清单和公开选择器。预期：覆盖率区分已发布、候选、回退、失败与旧值待确认；中断续跑后总量可核对，未发布语种仍不可公开。
- [ ] 3.4 实现 AC4 自动化：从无预制包的筹备语言开始，补普通键并提交关键键或变量缺失的版本。预期：以没有预制包的筹备语言演练缺键补译：普通键可生成或手填，关键键或变量不齐只可预览，全部校验并获批后才可公开。
- [ ] 3.5 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only home catalog upgrade`；从浏览器进入 `/admin/settings` → 新增日语并选择翻译范围 → `/admin/translations` → 历史补译、人工补录、检查进度。确认新增用例有执行记录。
- [ ] 3.6 复核业务结果与失败路径：预估并启动，关页再恢复；在运行中修改商品，重跑补缺。停用生成服务后导出缺项，以一条过期和一条新译文导入。用新会话对照 AC1–AC4，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [ ] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate backfill-locale-content --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [ ] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
