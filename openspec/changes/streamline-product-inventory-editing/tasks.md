# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#76 统一商品编辑与库存预警](https://github.com/durunsong/yoyo_mall/issues/76) · `main` · C5（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C5`

直接前置：[C1 #72 reorganize-admin-navigation](../reorganize-admin-navigation/proposal.md)、[A2 #58 localize-catalog-content](../localize-catalog-content/proposal.md)、[B3 #66 price-market-sellable-units](../price-market-sellable-units/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/product-operations/spec.md) · [隔离与验证约定](../../multi-market-operations.md)

## 1. 分区编辑、上下架与库存预警

- [x] 1.1 编写最小失败用例：到达上架时间后切换两种规格和市场。执行并确认失败原因是尚未满足「让可售规格与分区编辑结果一致，库存调整保护已有预留并按阈值穿越提醒」，不是环境或样本异常。
- [x] 1.2 按基础、媒体、规格、价格、翻译、物流、SEO、销售范围分区维护草稿，提交时关联稳定 SKU 和版本。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：不另建库存账或重做评价审核；不覆盖已预留数量，不默认启用预售。旧单规格可读。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 按上架时段及市场判可售；用现有库存减预留计算预警，记录阈值穿越，释放后重置提醒条件。补齐该入口的集成测试并运行，逐项核对 AC1：前台只显示到期且可售规格，切换后图价库存准确；列表注明币种。
- [x] 2.2 针对「整表覆盖会抹掉并发预留」落实以下保护：只更新授权字段并事务核对库存下限，不写预留账。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：提交重复 SKU、无效属性及小于预留量的库存。断言：重复 SKU、无效属性及低于已预留量的库存调整失败，不丢其他页签草稿。
- [x] 2.4 编写并运行 AC3：预留跨阈值、重复处理、释放再下架，回看旧单与评价。断言：阈值穿越仅提醒一次，可核对预留与可售量，停用后不能新购，旧单与评价关联保留。
- [x] 2.5 补充并运行「预留与预警恢复」回归：同一规格可售量因预留下降，释放后再一次跨越已配置阈值。预期：按库存减预留核对可售量，同一次穿越不重复提示，恢复后新穿越可再次提醒，不自动开启预售。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：新增一商品两规格，设置不同图、价、数量和可售区，按时上架；制造一次预留跨过阈值，再释放并下架。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest variant reserve reviews`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
