# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#82 按市场提供搜索联想和零结果推荐](https://github.com/durunsong/yoyo_mall/issues/82) · `main` · E1（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E1`

直接前置：[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/market-search-suggestions/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 市场联想与零结果推荐

- [x] 1.1 编写最小失败用例：快速输入 iph、耳机并切市场，使用键盘及触屏选择。执行并确认失败原因是尚未满足「根据当前市场和语言提供联想及明确标识的推荐，保持搜索命中数真实」，不是环境或样本异常。
- [x] 1.2 复用 A3 匹配集和 A4 目标解析，扩展分市场热词、语言同义词及前缀候选。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：不接外部搜索服务或个性画像；推荐区不能伪造命中数量，销量沿用已核实有效销量。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 按输入序列与市场隔离请求；沿用精确 SKU 优先和稳定排序，零结果推荐单列且重新验可售。补齐该入口的集成测试并运行，逐项核对 AC1：对应联想与目标正确，慢响应不会盖过新输入；手机和键盘能选、退、清空。
- [x] 2.2 针对「把推荐混入结果会污染搜索统计」落实以下保护：真实总数保持零，推荐点击与命中分开。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：搜索未知词且推荐中存在禁售、无价和下架商品。断言：零命中仍显示 0，推荐单独标识，禁售、下架、缺价商品不误导购买。
- [x] 2.4 编写并运行 AC3：切换排序、跨页搜索精确 SKU，再关闭联想。断言：SKU 优先与去重分页不回退；关闭联想后原搜索、手选热搜仍可用。
- [x] 2.5 补充并运行「稳定次序与可核验销量」回归：两款商品相关性或价格相同，切换销量排序并翻页。预期：相同条件重复访问顺序稳定，销量来自有效销售事实，精确 SKU 优先级保留。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：给甲市场配耳机同义词、iPhone 前缀及推荐分类，乙市场禁售其中一款；快速输入 iph、耳机、未知词并切市场和排序。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest catalog visibility`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
