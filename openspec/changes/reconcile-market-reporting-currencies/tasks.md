# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#93 按市场核对原币与报表折算](https://github.com/durunsong/yoyo_mall/issues/93) · `main` · F5（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F5`

直接前置：[B7 #70 freeze-market-checkout-prices](../freeze-market-checkout-prices/proposal.md)、[B8 #71 automate-exchange-rate-updates](../automate-exchange-rate-updates/proposal.md)、[F4 #92 manage-cross-border-returns](../manage-cross-border-returns/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/market-currency-reporting/spec.md) · [隔离与验证约定](../../multi-market-operations.md)

## 1. 市场原币账与报表折算

- [x] 1.1 编写最小失败用例：跨日部分退、在途退款和重复回调后核原币账。执行并确认失败原因是尚未满足「保留可核对的分市场原币账，报表折算独立注明历史依据和未覆盖金额」，不是环境或样本异常。
- [x] 1.2 在 commerceReport 以订单市场和事件发生日按选定时区分组，对成功收款与退款各自去重，原币独立汇总。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：仅供经营分析，不代替结算或法定账。交易调价、零售尾数不得用作报表汇率；无口径或历史率单列未折算。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 为获准报表口径记录事件、报表币、历史率版本、日期及舍入；明细、总计和导出使用相同覆盖范围。补齐该入口的集成测试并运行，逐项核对 AC1：原币分组和旧报表逐笔一致，成功退款只计一次，在途不冲减。
- [x] 2.2 针对「用当前零售率重算会改变历史净额」落实以下保护：缺依据金额按原币单列，不并入已覆盖折算合计。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：按固定历史率导出，修改当前率并加入缺率旧单。断言：按固定历史率可复算报表币金额；换当前率不改变冻结记录，缺率显示未覆盖金额而非零。
- [x] 2.4 编写并运行 AC3：切换时区及报表币，核对无市场记录与原始订单。断言：列表、汇总、导出在同一时区一致，旧无市场记录单列，切报表币不改变订单。
- [x] 2.5 补充并运行「交易汇率不替代报表依据」回归：只有带零售调价和尾数的交易率，没有经批准的历史报表率。预期：显示未覆盖原币金额，不套用零售策略或当前率，不跨币直接合计。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：准备不同市场两币收款、跨日部分退、重复通知、在途退款及缺率旧单；按日和币种切换后导出，更新当前汇率再复查。在隔离库校验金额精度、币种、历史记录以及重放前后的行数和余额。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest analytics refund`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
