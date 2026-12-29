# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#11 在下单前确认含税费和配送的统一报价](https://github.com/durunsong/yoyo_mall/issues/11) · `main` / B · `YO-SHOP-29a464d-09`

前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#4 snapshot-order-shipping-address](../snapshot-order-shipping-address/proposal.md)、[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/checkout-quote/spec.md)

## 1. 报价逐项核对

- [x] 1.1 补自动化回归：测试小计 100、运费 0、税 8、关税 5、保险 1、无折扣并提交订单，断言结算和订单均为 114，仅调整免邮门槛不改变关税。先运行并记录未满足的断言或已有保护。
- [x] 1.2 让详情摘要、购物车、结算和 POST /api/orders 共用服务端计价逻辑；扩展 calculateCheckoutTotals 纳入已配置费用，用 #3 原币精度逐项合计，免邮与关税各取自身规则。重跑本组用例，核实「报价逐项核对」断言通过。

## 2. 配送可用性

- [x] 2.1 补自动化回归：未选地址、换到未知市场、无有效线路或重量超过上限，断言未选地址明确标估算，其余说明不可配送，均不建单或预留。先运行并记录未满足的断言或已有保护。
- [x] 2.2 接入 #4 确认地址及 #5 已同步车，按国家精确匹配 MarketConfig 及启用的 ShippingZone；复核限制、重量、门槛，不用其他国家兜底。重跑本组用例，核实「配送可用性」断言通过。

## 3. 报价失效

- [x] 3.1 补自动化回归：报价过期，或确认后变价、改量、换地址、换线路、修改券，断言显示新明细与差异，重新确认前无新订单，旧单金额不变。先运行并记录未满足的断言或已有保护。
- [x] 3.2 为报价绑定用户、输入、版本、币种与有效期；变更后重算，在建单事务写入前复核确认版本和逐项金额，返回新报价而不是默许差额。重跑本组用例，核实「报价失效」断言通过。
- [x] 3.3 记录报价输入、版本、有效期、逐项金额及失效响应契约；用缺少确认信息的请求验证可重新确认，历史单查付不依赖新报价。

## 4. 集成验证

- [x] 4.1 扩展 pricing 和券校验、建单路由测试，隔离库对照两个市场的重量临界点、门槛、折扣、原币精度和失败前后的预留。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 执行证据

基于 `bd920c7d980e4eabe607c62f9de1fdca589d7f06` + #6 栈合入后的 `b901e7d42734123f4ef3837ce5d1bf03fae1324d`，Node 22.23.2、pnpm 9.15.9、Prisma 5.22、PostgreSQL 18.1 隔离库。`pnpm exec jest --runInBand --silent pricing.test quote.integration` 初次 108 ≠ 114，增字段后未确认仍 201 ≠ 409。最终 `pnpm exec jest --runInBand --silent` 按 address、cart、currency、reserve、quote 分库运行，95+3+6+6+4 全通过。覆盖换市场/用户/价格/数量/地址/券/线路、过期、临界重量和历史单，失败无新增预留。旧 schema 实际执行新增 SQL，`prisma migrate diff --exit-code` 无差异。

`pnpm type-check`、`pnpm build`、`pnpm exec prisma validate` 通过，`pnpm exec eslint src --no-fix` 0 错误、280 警告，`node scripts/check-storefront-i18n.cjs` 双语 526 处通过，缺键注入按预期失败。生产构建本地 Chrome `tests/e2e/{shipping,reservations,cart-sync,storefront-localization}.cjs` 通过。详情估算 → 购物车增量 → 改地址、用券 109 → 移除券 114 → 过期未增加预留 → 再确认入库 114；模拟支付初始化失败后查付原单。仅测试费率、隔离渠道；不代表真实渠道或市场审批，跨项交 [#27](https://github.com/durunsong/yoyo_mall/issues/27)。

## 5. 存量库回归

- [x] 5.1 在 `tests/e2e/legacy-catalog.cjs` 复现未配置保险仍列出市场、缺表时接口异常，验证地址簿、购物车、结算重试、订单与库存不变。
- [x] 5.2 在 `tests/e2e/batch.py` 验证独立只读预检拒绝错误目标、空市场及缺失部分唯一索引，确认迁移完整且有可报价市场时通过。
- [ ] 5.3 按历史迁移前置完成目标库核对与升级，确认实际运营费率、币种、线路及有效期；交由 #27 验收下单、支付与履约。隔离测试和生产暂停响应均不替代此项。
