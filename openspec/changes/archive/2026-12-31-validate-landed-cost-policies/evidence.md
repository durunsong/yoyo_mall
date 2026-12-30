## F2 · 核验税费关税保险与到手价

目标 `main`，先合 [F1 #127](https://github.com/durunsong/yoyo_mall/pull/127) `2a56a75a72812f82f3e5c7914a075515e207377c` 及前置。整链验收归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/settings` 到手价政策：市场原币门槛，明确小数费率、来源和 1–86400 秒报价时限；草稿只改编辑版本，核准只接收已保存的版本。串行事务同步 `MarketChange` 及审计、使配送说明失效待复核。旧规则标为 LEGACY_MARKET，不替存量补审批。仅显式零能按零计算；非零门槛不得跨币重贴标签。无新增税务口径，不提供法定税率。
- 后台国际配送加券试算，与结算共用券前商品小计、严格超门槛才计关税、各分项 HALF_UP 到分或 JPY 整数校验、最后扣券。报价、订单及行快照冻结计费基础、精度、审批引用、版本和 TTL；本人订单读原版，审批原文不进入公开报价。`20261231003400_landed_cost` 隔离库 9f4bf26b10c5 试迁移回滚、重放两读，旧 0.0600、空关税、版本 0、库存 7/3 均保留；先迁移再开放核准，异常停新写保留历史。
- 首次报价测试缺 policy 快照红灯；修复后报价及币种 22 项通过。`tests/e2e/landed-cost.cjs` 从后台以缺配置、未核准、明确零、非法精度、过期、版本冲突和 EUR 试算；USD 7 券，商品 50/100/150，税率 0.08、关税 0.05 门槛 100、保险 0.01，实得 47.50/102/164；结算 2→3 重确认，4 版发布后原单仍 3，模拟支付重复回执后全退 10200 分。无生产、外部付款或真实政策审批。
- `python3 tests/e2e/batch.py --only jest address recovery refund landed lanes` fe296bb63a81 退出 0，迁移、结构、生产构建、342 Jest、5 组 Chrome 通过且清理。`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（551 处）、`pnpm exec prettier --check`（政策、试算、测试）通过。
- 用户免用 engineering-standards，无外部案例或 SHA。按仓库规则、安装版 Next 16.3.3 Route Handlers、Internationalization；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
