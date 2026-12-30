## F1 · 配置国际配送区域与运费试算

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），规格依赖 B7、C1、A6。实际包含 [E7 #126](https://github.com/durunsong/yoyo_mall/pull/126) `a2c20850962494967aee56d3b9716794ae77bccc`，请先合该项及其前置。跨期验收归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/settings` 按市场配置币种专线、承运代码、时效、限重、邮编与禁运品类。选择真实商品或 SKU 试算，与购物车、结算共用服务端 `priceBasket`，保持按基础费及 ID 顺序匹配，非自动换汇。不以缺失价格或必要重量解释为免运费。线路保存与原有启停入口均增加版本、使原配送政策失效，保留草稿，须重新审核。串行事务与审计防旧写；报价包含版本和各项依据，订单页读取冻结明细，不反查当前线路。
- `20261231003300_shipping_lanes` 仅增量，隔离库 8dbee83d7130 试迁移回滚、重放及两读保留旧费 7.12、无指定币种、版本 0、库存 7/预留 3。无旧单补写；异常时停用新线路，保留历史读。保留原线路显式零重及按重费计算后校验最小单位的行为，新增配置写入即校验。未接承运商、不提供生产费率或审批、未操作生产或真实支付。
- 红灯：EUR 同币专线被拒，缺邮编仍给报价；修复后二者通过。回归发现旧 JPY 分数运费错误码变化，已恢复 INVALID_AMOUNT。`tests/e2e/shipping-lanes.cjs` 从后台覆盖 0.1–0.5kg，1–4 件 USD 7/0/14/0，超重、缺重量/邮编、禁类、无市场和错币阻断。`/shipping` 旧承诺撤销，`/checkout` CA 22 → US 7 → 停线重报 12，改为 23 后 `/account/orders/[id]` 仍为 12。
- 用户免用 engineering-standards，无外部案例或 SHA。按仓库规则、安装版 Next 16.3.3 Route Handlers、Internationalization；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（547 处）、`pnpm exec prettier --check`（线路、审计、试算、测试）退出 0。
- 最终 `python3 tests/e2e/batch.py --only jest address fulfillment lanes support variant` 退出 0，8d6d34689851 迁移、结构、生产构建、341 项 Jest、5 组 Chrome 通过并清理。
