# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#81 审核发布并恢复翻译版本](https://github.com/durunsong/yoyo_mall/issues/81) · `main` · D3（四期 · AI 翻译与审核） · `YO-MARKETS-V1-D3`

直接前置：[D2 #80 draft-protected-ai-translations](../2026-12-31-draft-protected-ai-translations/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/translation-release-review/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 译文审核、发布与恢复

- [x] 1.1 编写最小失败用例：驳回一条、变更另一原文后尝试批量通过。执行并确认失败原因是尚未满足「只发布仍与原文匹配且通过审核的选中译文，并支持追溯与恢复历史版本」，不是环境或样本异常。
- [x] 1.2 按字段展示原文、线上版本和候选差异，绑定审核人、审核结果及源版本，政策额外复核审批。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：只发布选中的语言和字段，不发布无关装修草稿；恢复生成新版本，不删除历史，不改历史订单。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 按选中项独立比较版本并发布；以新修订恢复历史内容，定向更新搜索、页面缓存与覆盖率。补齐该入口的集成测试并运行，逐项核对 AC1：未审、驳回和过期稿不出现在公开页面，部分失败明示可重试。
- [x] 2.2 针对「整页发布会夹带未审字段或装修」落实以下保护：事务只切换通过复核的字段指针，失败项保留原因。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：只发布选定商品与横幅英文，再访问搜索和市场预览。断言：通过后对应商品、搜索与目标市场预览一致；另一语种和未选字段不变。
- [x] 2.4 编写并运行 AC3：恢复上一版本、越权发布并尝试放行未审政策。断言：恢复后缓存与统计同步，操作人和来源可追溯，越权和未审批政策被拒绝。
- [x] 2.5 补充并运行「不同资源的发布隔离」回归：仅选中一项英文翻译，同一装修版本还有其他待审修改。预期：只改变该项有效译文，不连带发布无关装修或未审政策；旧订单不被重写。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：审核员预览双语商品和横幅，驳回一条，修改另一条原文后批量通过；重新审核有效稿，发布并回滚。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest locale home catalog support`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
