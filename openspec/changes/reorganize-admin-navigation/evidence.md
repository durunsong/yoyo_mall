## C1 · 重组后台工作台与功能导航

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。原计划导航本身无前置，但主线没有验收要求的商品翻译编辑器。实际基于 [A2 #96](https://github.com/durunsong/yoyo_mall/pull/96) `9e06d26ff42003ee0b3146aa244bd773a2fd4e00` 联调，请先合该 PR 及前置。不新造翻译页，不新增数据库变更。跨期验收归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 一份双语入口表供桌面、手机、面包屑和检索使用，9 组 13 个入口、6 个设置标签；复用 ADMIN / SUPER_ADMIN 角色检查，页面与接口分别鉴权。保留旧链接，不改旧编辑器的界面语言。订单队列和筛选共享条件，异常可查原单；搜索定位到商品、客户、翻译或设置标签。请求超时显示不可用，允许重试；作废过期的搜索请求。
- 红灯：待处理数字无链接，订单页不读筛选；联调还发现商品与客户命中后混入无关行。`tests/e2e/admin-navigation.cjs` 从中文 `/admin/dashboard` 校验三个队列计数、PENDING 订单、已付款但缺账异常、刷新与返回、旧首页配置、键盘检索打开商品 A 翻译和设置标签；英文 390px 模拟超时并重试、抽屉 Escape 与焦点、按 SKU 和客户检索。访客与普通账号直达页面 404、API 401/403；13 个已注册入口管理员可达。无生产操作、实付或外发邮件。
- 用户免用 engineering-standards，无外部案例及 SHA。遵循仓库约定、Next 16.3.3 安装版 usePathname、useSearchParams、Route Handlers、Proxy；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- `pnpm type-check`、`node scripts/check-storefront-i18n.cjs`（双语 527 处）、`pnpm lint:check`（0 错误 205 警告）、`python3 tests/e2e/batch.py --only jest settings history analytics home fulfillment catalog` 均退出 0，迁移、结构对照、生产构建、253 个 Jest（含分库集成）及 6 组浏览器通过，批次 23430a710831 已清理。`openspec validate --all --strict` 32/32，任务 10/10；UTF-8、相对链接和空白检查通过。
