# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#94 分析市场转化商品和经营异常](https://github.com/durunsong/yoyo_mall/issues/94) · `main` · F6（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F6`

直接前置：[E2 #83 measure-search-outcomes](../2026-12-31-measure-search-outcomes/proposal.md)、[E7 #88 deliver-reviewed-market-email](../2026-12-31-deliver-reviewed-market-email/proposal.md)、[F5 #93 reconcile-market-reporting-currencies](../2026-12-31-reconcile-market-reporting-currencies/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/market-performance-analysis/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 市场漏斗、异常与下钻

- [x] 1.1 编写最小失败用例：甲市场完成购买退款、乙仅零结果，再重放通知并切市场。执行并确认失败原因是尚未满足「让经营人员按市场下钻可复算的转化、销量及异常，并区分行为统计与实际收退款」，不是环境或样本异常。
- [x] 1.2 沿用 ShoppingEvent 及已核实成交事实，按事件、去重键和分母定义各阶段，显式保留缺失维度。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：不做广告归因，不把访问量当订单；遵守现有跟踪开关和拒绝偏好。缺失维度单列，访问统计不作为资金凭证。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 共用筛选条件串联漏斗、商品、搜索、活动及异常明细；金额引用 F5，缺价、无线路和待售后提供回查入口。补齐该入口的集成测试并运行，逐项核对 AC1：受控漏斗逐段与事件去重数相符，市场切换不重复归因；无样本不显示虚假转化。
- [x] 2.2 针对「用浏览事件反推实收会失真」落实以下保护：跟踪关闭不采集，账务只取已核验流水，空分母不报虚假转化。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：按商品、活动、设备等下钻异常并与原币账逐项核对。断言：商品有效销量、退款和原币金额与账务视图一致，异常入口能还原筛选项。
- [x] 2.4 编写并运行 AC3：拒绝跟踪或让分析服务失败，再下单并查看缺维度历史。断言：拒绝跟踪不采集，分析失败不阻断下单；无个人信息进入事件，旧维度不被猜测。
- [x] 2.5 补充并运行「统计与账务分离」回归：拒绝跟踪的订单完成真实业务收款且后续有成功退款。预期：不补造浏览事件，账务仍按原币收退记录核对，缺失来源及市场维度单独列示。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：模拟甲市场从活动搜索、选规格、加购、确认、付款到退款，乙市场仅搜索无结果；重复通知、关闭跟踪后比较仪表板和明细。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest analytics catalog refund`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
