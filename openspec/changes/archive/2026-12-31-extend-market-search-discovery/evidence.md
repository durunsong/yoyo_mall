## E1 · 按市场提供搜索联想和零结果推荐

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），规格前置 A4、B5、C1；实际联调基线 [D3 #119](https://github.com/durunsong/yoyo_mall/pull/119) `08f05b9a3a2b728a04d2b8b525fc0eb7c6589d66`，已含商品时段、市场限制、搜索项身份和翻译发布。按总览先合该 PR 及依赖。搜索统计交 [#83](https://github.com/durunsong/yoyo_mall/issues/83)，跨项复测归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/settings` 复用 PostgreSQL 搜索配置和修订锁，无表结构变更。旧配置默认不开联想；新增市场、开关及仅用于零结果的商品或分类。顶栏与列表共享前缀候选、热搜和键盘选择，按已确认市场、语言和输入隔离，150ms 防抖，最多 8 项。`/api/search/suggestions` 按可售时段、库存、市场报价复核；推荐不参与检索或总数。不使用外部服务、个性画像或逐键统计。
- SSR 和 API 都先固定精确 SKU，再按所选条件排序，稳定 ID 兜底。相关性按商品名称、已发布双语名称及别名的精确、前缀、包含评分。销量与原币报表复用同一收款校验，累计已核实订单件数，确认市场仅计对应市场，不按退款金额推测退货。按 500 个商品分批取排序资料，未做大目录及大订单量性能压测。
- 红灯：跨市场同义词被拒、后台缺少开关、请求未完成时 Escape 仍弹出列表。`tests/e2e/market-discovery.cjs` 从管理员保存、访客 IE/AU 切换、英文键盘和中文手机实测：延迟 iph → 耳机、取消、清空、选择，未知词真实 0 命中，单列分类和有效商品，排除禁售、缺价、撤下；同价分页和销量排序验证 SKU 优先、收款不符的 99 件不计。关闭联想保留热搜。断言限定可见主区域，避免预渲染隐藏副本。
- 用户免用 engineering-standards，无外部案例或 SHA。依据项目规范与安装版 Next 16.3.3 Route Handlers、useRouter、Server and Client Components。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome；未操作生产、实付或外发邮件。
- `pnpm type-check`、`pnpm lint:check`（0 错 193 警告）、`node scripts/check-storefront-i18n.cjs`（533 处）、`pnpm exec prettier --check`（搜索配置与新增模块）、`python3 tests/e2e/batch.py --only jest catalog visibility analytics` 退出 0。批次 0c6d4e6954c0 迁移对照、生产构建、323 项 Jest、3 组浏览器通过，已清理。
