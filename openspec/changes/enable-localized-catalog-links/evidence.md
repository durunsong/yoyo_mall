## E3 · 让语言化商品与分类链接可分享

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），规格前置 A2、B4、C4。基于 [E2 #121](https://github.com/durunsong/yoyo_mall/pull/121) `15a096b8ca8fd5fba67023f2255e79eca5e0154b` 联调，先合该项和前置。索引归 [#85](https://github.com/durunsong/yoyo_mall/issues/85)，全链路复验归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 沿用两个语言首页的路由结构，目录、分类、详情直接导出同一套页面与查询。`src/proxy.ts` 在流式渲染前检查资源与销售时段，给 SSR 传语言和真实资源标识。旧无前缀 ID、slug、lang 和筛选继续可读；带前缀的历史地址跳转至相同资源的现行 slug，保留规格、评价标签和筛选。首页导航、货架、分享、搜索、语言及币种切换共用路径规则，后台配置仍存稳定 ID。目录访问和预取不持久化语言，保留 A1 直接访问语言首页的选择行为，不更改市场、购物车、账户或支付地址。
- `20261230002800_catalog_paths` 按商品/分类分别预留 ID、现有与历次 slug。语言共享同一资源标识。新增和改名由同事务触发器防止争用，历史链接不能转给其他资源。管理员显式改名才更改地址，后台单改名称不轮换。隔离旧库 68db35680fed 试迁移回滚、重放两读均为两条路径，旧商品和库存未变。存量 ID 与其他资源 slug 冲突需先人工核对，不自动改归属；部署先迁移，回退保留表和触发器。无法还原从未记录的历史别名。
- 红灯：切语没换路径、换币没清价筛、跨偏好分享首屏中文、预取覆盖语言。改用实际页面而非 rewrite，限制语言首页写入为文档导航。`tests/e2e/catalog-links.cjs` 实测管理员改名、匿名拒绝、历史冲突、旧址、移动端筛选、停用与下架 404、锁表 503 后恢复。`shopping-preferences.cjs` 从英文首页键盘操作、选择 Sky、加入购物车并切中文，另页访问英文分享链接，首屏语言、规格、US.USD、偏好和车内规格核对；`variant-selection.cjs` 预取后回归账户、结算返回与退款。
- 用户免用 engineering-standards，无外部案例或 SHA。执行项目规范与安装版 Next 16.3.3 Internationalization、Proxy、NextResponse、headers 指南；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。仅隔离环境，未连接生产、实付或外发邮件。未验证部署平台边缘缓存或其他浏览器。
- 扩展回归 8b9ddcbf2379 中 variant、support、reviews、legacy、visibility 通过，home 和 catalog 失败：Chrome 在整分拒收 `:00`，单独复现后改用原生规范值，home 在 5430eff2c9e4 重跑通过；原生输入「书架」在 React 接管时提交成空，新增红灯并改由 DOM 保存真实输入，搜索组件 8/8。最终 `python3 tests/e2e/batch.py --only jest indexing locale catalog` 批次 12b4bf0750c4 退出 0，迁移结构对照、生产构建、328 项 Jest 和全部 3 组浏览器通过并清理。扩展套件未在最后一次搜索框改动后全部重跑。`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（533 处）、`pnpm exec prettier --check`（代理和链接相关模块）通过。
