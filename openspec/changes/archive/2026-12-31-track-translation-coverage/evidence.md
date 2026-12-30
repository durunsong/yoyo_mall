## D1 · 集中盘点缺译与过期译文

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），规格依赖 A2、A4、A5、A6、A7、C1，实际还消费 C3、C4 的市场快照与页面和 C7 审计。验收基线为 [C7 #116](https://github.com/durunsong/yoyo_mall/pull/116) `e9d6d10e1867fafbba29fc7133e692a26b9c7ff3`，先合其及前置。跨项复测归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/translations` 及 `/api/admin/translations` 仅管理员可用。白名单扫描商品、配置、页面与通知模板，排除订单、用户内容、地址及凭据。按资源、字段、目标语言定位，记录原文和线上版本。只把同源有效发布计入完成数，静态词典单列。旧配置经人工确认，不把原文回退计入；编辑器深链、单字段商品手工补译和发布带版本和审计。配置仍走原审批入口，未接 AI。旧搜索项按稳定目标、种类和同目标序号补身份，编辑后固化，普通排序不丢任务。
- `20261230002300_translation_work` 只增表，不补录历史；先迁移再部署，回退应用保留表。隔离旧库 38735adf96e8 试迁移回滚、重新应用两读 0 行，旧品 USD 12、库存 7、预留 3 不变。扫描按一次快照加载，未做大库容量压测。
- 红灯包括改原文仍计 2/4、未知来源算发布、旧候选遮挡新发布、入口 404、排序丢身份。`tests/e2e/translation-coverage.cjs` 实测注册登录、匿名拒绝、英文 1280 键盘和中文 390 深链，四字段 2/4 → 修改原文 1/4 → 候选不影响线上 → 手工发布 2/4，旧版 409、停用出分母、热搜确认与排序、修改后过期。修正测试等筛选结果再定位可见控件。
- 用户免用 engineering-standards，无外部案例或 SHA。按项目规则和安装版 Next 16.3.3 Route Handlers、Server and Client Components、Internationalization。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`pnpm type-check`、`pnpm lint:check`（0 错 193 警告）、`node scripts/check-storefront-i18n.cjs`（530 处）、`python3 tests/e2e/batch.py --only jest locale home support catalog` 退出 0。批次 cdfc85b9cf1d 迁移对照、生产构建、318 项 Jest、4 组浏览器通过，已清理。未操作生产、实付或外发邮件。
