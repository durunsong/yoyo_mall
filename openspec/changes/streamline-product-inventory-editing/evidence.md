## C5 · 统一商品编辑与库存预警

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合 [C1 #110](https://github.com/durunsong/yoyo_mall/pull/110)、[A2 #96](https://github.com/durunsong/yoyo_mall/pull/96)、[B3 #104](https://github.com/durunsong/yoyo_mall/pull/104)；为贯通购物车和建单实际还依赖 [B7 #108](https://github.com/durunsong/yoyo_mall/pull/108) 及前置，集成基线 `5d3b4c882720103dba0d176c94a000b198049c55`。跨项验收归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/products` 管理品牌、规格属性、图、价、可售量、阈值、物流、SEO、市场和上架时段，展示最近评价；翻译与市场价格仍由原编辑器独立保存。按商品版本和原库存量校验，串行化事务内只改总量和阈值，不覆写预留。前台目录、分类、实时详情、心愿单、购物车、建单按已确认市场与 UTC 半开区间判定；不依赖定时任务，按请求生效。
- `20261230002000_product_operations` 增量列与库存行触发器，同事务记录可售量进入低库存的轮次，管理员按轮次去重，旧低库存从 0 开始。隔离 PostgreSQL ce65bea1b6d2 先重放旧迁移并插入在售单品，试迁移、事务回滚、重放、两次读取：价格 12、库存 7、预留 3、未开预售不变，销售范围空、起止为空、轮次 0。无历史补录。上线须先迁移，恢复旧应用保留增量列。
- 红灯：缺少规格规则、上架列和旧稿扣减保护。新单元与 catalog 集成复测冲突、到期、扣减后旧稿拒绝。`tests/e2e/product-operations.cjs` 真实管理员建双规格商品，重复 SKU、空属性 400 保留草稿；定时 US 上架，GB 不可见，双语手机与键盘切换两张图和 USD 31/32；未授权拒绝，建单预留 1 后可售 2，阈值 2 只提醒一次，写入 0 返回 409，取消恢复、再预留提醒 ID 改变；停用拒购，归档后原订单行与评价保留。图片响应、本地支付事件使用替身，未连接生产、OSS、实付或外发邮件。
- 用户豁免 engineering-standards，无外部案例或 SHA。采用项目规范和安装版 Next 16.3.3 Server and Client Components、Forms、Route Handlers。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- `pnpm type-check`、`pnpm lint:check`（0 错 203 警告）、`node scripts/check-storefront-i18n.cjs`（531 处）、`python3 tests/e2e/batch.py --only jest variant reserve reviews catalog cart legacy` 均退出 0。隔离批次 dac17c6d7034 已清理，迁移对照、生产构建、298 项 Jest、6 组浏览器通过。
