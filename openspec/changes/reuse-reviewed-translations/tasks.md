# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#142 B3 复用已审译文并保护品牌术语](https://github.com/durunsong/yoyo_mall/issues/142) · `YO-L10N-V1-B3` · `main`

直接前置：[#140 B1](https://github.com/durunsong/yoyo_mall/issues/140) `inventory-draft-translation-fields`、[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [x] 1.1 准备可复用的隔离数据：两个商品有相同颜色“黑色”和已审英语译法；另有同词不同含义、不同语言、品牌、SKU、变量和 HTML。验证基线可重复初始化。
- [x] 1.2 先写并运行最小失败用例，断言「仅在同语境、同策略且保护片段匹配时复用已审译文；人工锁优先，术语变更不自动改写线上值」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [x] 2.1 增加术语维护、停用和审计；验证冲突能定位且旧规则仍生效。
- [x] 2.2 实现受保护片段提取和精确记忆查找；比较同词异义与命中时的外呼计数。
- [x] 2.3 在候选准备前检查锁与有效值，校验还原结果；验证策略更新仅使记忆失效。
- [x] 2.4 验证兼容与恢复：从可证明通过审核的记录建立索引，保留既有固定保护规则；异常时停用新增词表或记忆读取，不重写已发布译文。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [x] 3.1 实现 AC1 自动化：在两个商品中生成同义颜色，改变语境、参数或语种再请求。预期：同语境已审内容直接命中，外呼计数为零；不同语境、语言、参数或失效版本不误复用。
- [x] 3.2 实现 AC2 自动化：还原含品牌、链接、型号和变量的富文本并故意破坏保护片段。预期：品牌、型号、链接、富文本结构和变量正确还原，术语冲突可定位；篡改、漏项不得成为可发布稿。
- [x] 3.3 实现 AC3 自动化：修改或停用术语，再对已锁译文发起准备。预期：词表可修改、停用和审计；人工锁优先，记忆失效后仅提示重新准备，旧线上译文保持可追溯。
- [x] 3.4 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only catalog home`；从浏览器进入 `/admin/translations` → 术语/记忆 → 在 `/admin/products` 的颜色及名称字段预检。确认新增用例有执行记录。
- [x] 3.5 复核业务结果与失败路径：添加保留词及指定译法，生成多项候选；修改术语后重新检查，提交缺变量或改型号的候选。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [x] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate reuse-reviewed-translations --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [x] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
