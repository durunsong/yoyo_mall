# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#86 按市场投放优惠券和促销活动](https://github.com/durunsong/yoyo_mall/issues/86) · `main` · E5（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E5`

直接前置：[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[D1 #79 track-translation-coverage](../2026-12-31-track-translation-coverage/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/market-promotion-eligibility/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 活动与用券资格一致性

- [x] 1.1 编写最小失败用例：跨甲乙市场比较门槛上下和到期前后的活动与报价。执行并确认失败原因是尚未满足「按相同市场、时间、商品、金额及币种规则判定活动展示、用券与最终核销资格」，不是环境或样本异常。
- [x] 1.2 把活动文案、市场、币种、商品、时段与已有券绑定；预览、活动页、验券和报价走一套资格判断。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：沿用已有一单一券和核销释放规则，不擅定叠加、返券或另建优惠账；旧券保留原适用范围。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 建单事务复核最后名额并复用 CouponRedemption 占用、核销和释放，失效时要求重新确认。补齐该入口的集成测试并运行，逐项核对 AC1：活动展示与优惠资格一致；门槛、币种和过期边界可复算，乙市场不能套用。
- [x] 2.2 针对「页面可领不等于最终占有」落实以下保护：试算只读，以事务成功为准并展示不可用原因。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：两人争最后一个名额，取消获胜订单再重放通知。断言：预览不占券；最后名额只成功一次，取消按原流程释放，重复通知不二次核销。
- [x] 2.4 编写并运行 AC3：确认前使活动失效，关闭活动后查看已有订单。断言：失效需重新确认价格，不影响已下单金额；关闭活动后旧订单仍可查。
- [x] 2.5 补充并运行「单券与历史订单」回归：在已经使用一张券时再选另一活动，并在订单完成后关闭该活动。预期：按已有单券规则处理，不叠加优惠、不重复核销，已确认订单金额不变。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：配置市场甲限定的双语满额券，设置最后一个名额；从活动入口加购，在门槛上下、到期前后、跨市场切换及两个用户并发建单下验证。在隔离库校验金额精度、币种、历史记录以及重放前后的行数和余额。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest home cancellation recovery`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
