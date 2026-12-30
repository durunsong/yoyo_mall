## B6 · 切换市场时重算购物车与优惠

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合 [B5 #106](https://github.com/durunsong/yoyo_mall/pull/106) `7a2db8c060cd84892e2c5b9d7f7ac13024e9fb6c` 及其前置。本次在该基线上联调；跨币建单冻结交 B7，六期 E2E 归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 购物车接口、访客同步、抽屉、整页与验券复用服务端 SKU 价格；禁售或缺价行保留数量和删除入口，不给混币合计，阻止结算。试算不写偏好，确认在用户购物车锁内复核版本，过期返回 409，不扣库存和券。访客按草稿版本同步；跨标签刷新时保留弹窗、隐藏旧总价。
- 券新增成对可空市场和币种约束；原券仅按原商品和市场币种使用。未新增运营券编辑器。隔离旧库增量迁移及隐藏/恢复演练退出 0：ORIGINAL 5.00、门槛 24.00、行数 1 前后不变，EUR 2 同键重复写入一行。回退先暂停新规则及新券，保留字段及历史，不能让旧读路径无限制读取新券。

## 验收与复跑

- 红灯：禁售行误显 36、试算原返回 400、商品和市场原币不同时旧券误通过、抽屉无切换入口、标签页改量卸载弹窗。修复后定向 35 项通过：EUR 9.55×2+3.40=22.50，门槛 22.50 通过、22.51 拒绝，改价改量拒旧、重复确认不占用。`pnpm exec jest --runInBand --silent src/components/cart/cart-sync.test.tsx` 7/7，覆盖迟到响应。
- `tests/e2e/cart-market.cjs` 真实登录两 SKU、USD 12+12、BASE 券，抽屉切 DE 取消、仅切 EUR 取消、断网重试、另一个标签加量至 36，拒旧再确认、两页一致、换 EURO 券；确认禁售保留行，直达 checkout 拦截，无预留。中文游客缺价行可删；登录合并丢响应重试 1+2=3。
- `pnpm type-check`、`node scripts/check-storefront-i18n.cjs`（双语 531 处）、`pnpm lint:check`（0 错误 204 警告）退出 0。`python3 tests/e2e/batch.py --only jest cart guest recovery locale legacy variant` 退出 0：隔离迁移、结构比对、生产构建、214 个 Jest 和 74 个分库集成、6 组 Chrome 通过，批次 fcffb50808fc 已清理。
- 用户免用 engineering-standards，无外部案例或 SHA；按项目规则与 Next 16.3.3 安装版 Server and Client Components、Route Handlers、cookies 指南。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。未操作生产、实付或发信。
- `openspec validate --all --strict` 41/41，任务 11/11；32 个文件编码和链接检查通过。
