# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#145 C3 保存草稿后只翻译变化的字段](https://github.com/durunsong/yoyo_mall/issues/145) · `YO-L10N-V1-C3` · `main`

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`、[#144 C2](https://github.com/durunsong/yoyo_mall/issues/144) `run-durable-translation-jobs`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [x] 1.1 准备可复用的隔离数据：中文源品、英语与日语目标、两个复用英语的市场、停用法语；翻译服务故意挂起。验证基线可重复初始化。
- [x] 1.2 先写并运行最小失败用例，断言「在原文保存成功后按目标语异步准备变化字段，允许关闭自动准备及主动重译，不让保存或顾客请求等待翻译」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [x] 2.1 在商品创建、修改、复制及导入的成功提交边界记录快照和意图；验证回滚零任务、关页可补偿。
- [x] 2.2 按目录及清单计算字段差异，过滤源语、锁定及重复语言；以各类单字段改动核对任务集合。
- [x] 2.3 接入自动开关、一键、单项重译和可选发布前补缺；验证重放幂等、主动重译有新身份、慢服务不阻塞保存。
- [x] 2.4 验证兼容与恢复：先启用意图落盘和幂等消费，再接保存、导入与复制；回退时关闭自动展开，保留已提交意图和处理游标供恢复，不回滚商品。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [x] 3.1 实现 AC1 自动化：阻塞服务再保存商品，分别回滚保存事务和中断后续调度。预期：阻塞替身未响应时保存已返回、草稿可重开；失败保存不产生幽灵任务，成功后调度失败可查可恢复。
- [x] 3.2 实现 AC2 自动化：重复保存、只改库存或图片、再仅改描述与替代文字。预期：只改描述时每个符合条件的目标语只准备该字段一次，非文案变化零任务；禁用后手工编辑仍可用。
- [x] 3.3 实现 AC3 自动化：重放同一手动请求，再发起新一轮重译并复制或导入商品。预期：显式重译区分主动新版本与请求重放，不能覆盖人工锁；任务晚到不覆盖较新源版本。批量导入/复制不继承原商品任务状态。
- [x] 3.4 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only catalog legacy visibility`；从浏览器进入 `/admin/products` → 新建/编辑 → 保存草稿；`/api/products` 创建与按 ID 修改；批量导入和复制沿用既有提交入口。确认新增用例有执行记录。
- [x] 3.5 复核业务结果与失败路径：保存后继续编辑库存；再保存相同内容、只改描述、回滚一次失败保存、重复提交一键请求并切断调度再恢复。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [x] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate enqueue-changed-translation-fields --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [x] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
