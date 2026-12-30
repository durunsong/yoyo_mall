# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#79 集中盘点缺译与过期译文](https://github.com/durunsong/yoyo_mall/issues/79) · `main` · D1（四期 · AI 翻译与审核） · `YO-MARKETS-V1-D1`

直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/translation-coverage/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 动态翻译覆盖率与定位

- [x] 1.1 编写最小失败用例：扫描四个必译字段，修改一条已译原文再补译发布。执行并确认失败原因是尚未满足「按当前原文与必译字段如实统计发布覆盖率，并让运营人员定位到待处理字段」，不是环境或样本异常。
- [x] 1.2 登记资源种类、稳定 ID、字段、必填性、语种和源版本，按同一集合生成列表及覆盖率。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：静态词典与动态覆盖率分别统计；不将回退值算完成，不拿客户输入和历史账单做翻译源。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 在翻译中心按缺译、草稿、待审、过期等筛选并深链编辑器，手工补译后重算；静态词典单列。补齐该入口的集成测试并运行，逐项核对 AC1：初始 2/4，原文变化后仅受影响译文过期；列表与统计一致，审核发布后恢复。
- [x] 2.2 针对「回退值会虚增完成率」落实以下保护：只有当前源版本下的有效已发布译文进入分子，来源不明待确认。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：重复扫描、停用资源并导入来源不明旧内容。断言：同源重扫不重复；删除或停用资源按规定移出分母，旧内容来源不明标待确认。
- [x] 2.4 编写并运行 AC3：从任务定位商品、热搜、装修并检查排除内容。断言：可直接定位商品、搜索和模块字段，用户内容、原始地址与凭据不出现在任务里。
- [x] 2.5 补充并运行「统计分母排除回退」回归：四个必译字段中两个已发布，一个使用原文兜底，一个只有草稿。预期：仅两个计为完成，缺译、草稿和静态词典检查分开呈现。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：准备 4 个必译字段，其中 2 个已发布、1 空、1 草稿；查看英文进度，再修改已译字段原文并手工补译。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest locale home support`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
