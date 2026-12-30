# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#89 配置国际配送区域与运费试算](https://github.com/durunsong/yoyo_mall/issues/89) · `main` · F1（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F1`

直接前置：[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/market-shipping-rates/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 国际配送线路与试算

- [x] 1.1 编写最小失败用例：对比两条线路在限重、免邮门槛上下的试算和结算。执行并确认失败原因是尚未满足「让顾客和运营人员对同一地址与购物篮得到相同的可用线路及费用，缺依据时明确阻断」，不是环境或样本异常。
- [x] 1.2 沿用 resolveMarket 与 selectShippingZone，按市场筛线路，统一校验目的地、限制、计价币、重量和时效。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：不假定可配送国家、实际运价、实名字段或承运合同。保留已有地址和报价；新规则只影响新确认。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 共用 priceBasket 的基础费、重量费、燃油与免邮顺序；将线路版本带入报价并保存确认快照，服务说明另验审批。补齐该入口的集成测试并运行，逐项核对 AC1：有效线路和每项运费与试算一致，免邮与限重上下界有用例；服务页不再展示失效费用承诺。
- [x] 2.2 针对「无有效输入不能当免邮」落实以下保护：缺计费依据时说明缺项，只对明确生效的免邮规则返回零。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：缺必要重量、邮编、禁售品类或无线路时提交。断言：缺重量、地址不全、禁售或无可用线路有明确阻断，无静默免邮。
- [x] 2.4 编写并运行 AC3：报价后停用所选线路，修正后重报并查询旧订单。断言：线路变化使旧报价需重确认；订单仍显示原线路和费用，失败可修正重试。
- [x] 2.5 补充并运行「线路版本冻结」回归：试算后调整运费或免邮门槛，再查看已下单和未提交的同一购物篮。预期：原单保留原线路与费用，新交易重新确认；费用缺换算依据时不以零或原数字代替。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：建立两条测试线路及不同重量商品，从后台试算后到 /checkout 改国家、邮编、重量和购物车金额，停用所选线路。在隔离库校验金额精度、币种、历史记录以及重放前后的行数和余额。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest address fulfillment`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
