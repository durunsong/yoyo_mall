## B5 · 统一市场商品展示与价格筛选

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合 [B3 #104](https://github.com/durunsong/yoyo_mall/pull/104) `8bb0082be5b9e8600cb57baeb7660c5cb4fca383`、[B4 #105](https://github.com/durunsong/yoyo_mall/pull/105) `24d62aa419642d0cb27b317b942465c67f4531e8`、[A5 #99](https://github.com/durunsong/yoyo_mall/pull/99) `9ee06b5bbf7c6f9f9e8b9d7a0d96d73d1a4810de` 及各自前置。集成基线 `3a61fa7122abd2f52e88a0d68334616c8f624566`。

- 服务端读取确认的市场；未选择时沿用原币，不把默认推荐当确认。商品卡优先使用有库存的最低有效规格价，不以父级覆盖。分类、列表、推荐、折扣、详情、实时接口和心愿单共用 B3 价格。无价不输出购买报价或 SEO Offer；换币清除价格区间和页码，保留搜索、分类和排序。没有新增迁移，回退可撤下读路径，不改变历史订单。
- 无跨请求价格缓存：请求内复用换算时点及策略，按市场、币种、发布和报价版本重挂详情；按语言隔离实时读数并保留评价标签，取消过时读取。每 500 行批量算价再过滤、排序和分页，只补取所选页的完整卡片。仍需遍历符合非价格条件的候选，未做生产规模压测。购物车重算与交易冻结分别交 B6、B7；跨期 E2E 归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。未操作生产、实付或外发邮件。

## 验收与复跑

- 红灯：GBP 原价 10/20 对应 EUR 80/45，原过滤总数 0（预期 2）；浏览器换币未提示。现按展示价排序，含边界的两页与 API、分类计数一致，第 501 个低价项仍在首位。单测按无偏好模拟框架请求上下文，订单历史保留原货币格式，商品卡改验明确币码。
- `tests/e2e/market-catalog.cjs` 真实登录，在 `/products` 换 JPY 后清空金额，保留 Quartz 及分类，按 450–800 分页；详情键盘选 Green 650、划线 900，挂起实时响应再切 CNY 65.00。释放旧响应不回写；中文 390px 手机切 Blue 45.00，对照首页、折扣、心愿单；无价及禁售的当前商品按钮禁用、接口空价格、无 SEO 报价，不影响合法推荐购买。
- 用户明确免用 engineering-standards，无案例或外部提交 SHA。依据项目规范和安装版 Next 16.3.3 的国际化、数据获取、缓存、Route Handler、useSearchParams 指南。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- 回归修复：旧心愿单缺图仍能展示，详情切语不重置评价标签。新增跨标签仅切语言的失败用例：先前价格条件被清空；现在无新币种或仍为原币时完整保留查询参数。`pnpm exec jest --runInBand src/lib/shopping-preferences.test.ts` 3/3。
- `pnpm type-check`、`node scripts/check-storefront-i18n.cjs`（双语 526 处）、`pnpm lint:check` 均退出 0；lint 有 205 条警告、0 错误。
- `python3 tests/e2e/batch.py --only jest catalog variant home locale guest legacy indexing visibility` 退出 0：隔离迁移、结构比对、生产构建成功；213 个 Jest + 72 个分库集成通过，8 组 Chrome 全通过，批次 23023e7ac55d 已清理。
- `openspec validate --all --strict` 40/40，任务 10/10。验收版本含上述前置，未合并主线。
