# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#68 统一市场商品展示与价格筛选](https://github.com/durunsong/yoyo_mall/issues/68) · `main` · B5（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B5`

直接前置：[B3 #66 price-market-sellable-units](../2026-12-31-price-market-sellable-units/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/market-catalog-pricing/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 前台价格、筛选与分页一致性

- [x] 1.1 编写最小失败用例：按市场价格与原价反序的商品筛上下限并进入详情切规格。执行并确认失败原因是尚未满足「让所有入口按同一市场可售价格展示、过滤和排序，切换语言不得改变同币售价」，不是环境或样本异常。
- [x] 1.2 将 B3 可售单元投影接入商品卡、详情、推荐、心愿单与实时接口，统一格式化和币种标识。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：不在浏览器自行换算。保留旧查询入口；切币时明确处理原筛选金额并提示，不把同一数字默认为另一币。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 服务端按有效展示价过滤排序后计数分页；切币时提示并清除不再同币的金额条件，保留其他有效参数。补齐该入口的集成测试并运行，逐项核对 AC1：同一单元在各入口的售价、划线价、币种一致；上下限、总数及分页按有效价。
- [x] 2.2 针对「仅在当前页换算会漏项」落实以下保护：缓存包含市场、语言、币种和价格版本，迟到响应按选择代次丢弃。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：切换市场时插入无价和禁售项，延迟原市场响应。断言：禁售不进入在售推荐，无价不可加购；过期缓存或慢响应不串市场。
- [x] 2.4 编写并运行 AC3：同币切语，再看 JPY、CNY 和无配置旧链接。断言：同币不同语言数值相同，JPY/CNY 可辨，旧链接与无配置原币用户可用。
- [x] 2.5 补充并运行「价格条件的币种变化」回归：以原币金额上下限过滤后换币。预期：提示并清除不再同币的金额限制，保留可用的其他筛选条件，不能直接把原数值当成新币金额。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：准备基础价格顺序与市场价顺序相反的两款商品、无价和禁售 SKU；跨两个市场访问列表，筛选价格、排序、翻页、进详情并换规格。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest catalog variant home`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
