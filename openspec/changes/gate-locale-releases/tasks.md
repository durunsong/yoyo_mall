# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#148 D2 按语言审核、发布和恢复有效译文](https://github.com/durunsong/yoyo_mall/issues/148) · `YO-L10N-V1-D2` · `main`

直接前置：[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`、[#145 C3](https://github.com/durunsong/yoyo_mall/issues/145) `enqueue-changed-translation-fields`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [x] 1.1 准备可复用的隔离数据：商品英日两语、另一版本装修、待审政策，准备旧线上值、缺必填、过期、已驳回和有效稿。验证基线可重复初始化。
- [x] 1.2 先写并运行最小失败用例，断言「按资源与语言整组决定译文是否生效；审批、发布及恢复均检查有效修订，禁止通用操作越过业务审批」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [x] 2.1 统一预览、驳回、确认及发布门禁，旧接口同样验证；测试高风险拒绝和默认人工策略。
- [x] 2.2 按组事务切换并写决定与刷新意图；重放同一请求验证独立结果和组内原子性。
- [x] 2.3 刷新缓存、索引与统计，接入恢复和补偿；新会话核对有效值、历史和覆盖率。
- [x] 2.4 验证兼容与恢复：先统一旧目录接口与审核入口的决策，再开放显式低风险规则。回滚关闭自动规则，选择仍符合审核的历史版本产生新决定，不能直接覆盖审计。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [x] 3.1 实现 AC1 自动化：批量选择不同资源和语种，其中一组缺必填，重复提交。预期：同一资源语言组内必填不齐则整组不切换；独立组结果明确，成功项不因重试重复发布，失败项列出原因。
- [x] 3.2 实现 AC2 自动化：用旧直写接口提交过期、驳回和未审批内容，再启用低风险规则。预期：草稿、未审敏感内容、过期或越权不能上线；仅已启用的低风险规则可自动通过，触发原因有记录。
- [x] 3.3 实现 AC3 自动化：发布后使刷新失败，补偿后恢复并用全新会话核对。预期：发布与恢复均可在全新会话确认可见值、覆盖率和历史，缓存失败可恢复；恢复生成新版本，审计包含操作者、来源和修订。
- [x] 3.4 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only home catalog support`；从浏览器进入 `/admin/translations` → 待审核 → 预览/驳回/选择发布/恢复；从旧商品翻译接口提交同一组修订。确认新增用例有执行记录。
- [x] 3.5 复核业务结果与失败路径：两会话改源文和批量发布；只发布日语有效组、模拟缓存刷新失败，恢复上版，再尝试绕过政策审核。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [x] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate gate-locale-releases --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [x] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
