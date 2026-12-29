## 1. 商品可见性

- [x] 1.1 在隔离库准备三种状态，从列表、详情、实时接口复现并验证公开读取和数量一致。
- [x] 1.2 真实登录普通客户与管理员，验证管理列表权限、状态筛选、禁止共享缓存和前台范围。
- [x] 1.3 运行构建、类型、静态检查、回归、Chrome E2E 与 OpenSpec 严格校验；核对后续集成。

## 验证记录

- [总览 #2](https://github.com/durunsong/yoyo_mall/issues/2) · [#14 第三条](https://github.com/durunsong/yoyo_mall/issues/14) · 基于 `main` `2de43d896c00ea96e266d2e6b32ffbc33f57cc63`。Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22、PostgreSQL 18.1、Chrome。未引入依赖。
- 使用无本地配置的隔离工作树，本机一次性 PostgreSQL 空库 `yoyo_visibility_test`，仅在本机用 `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` 生成模型并加主线购物车索引。设置 `YOYO_VISIBILITY_TEST=1`、本地认证和仅指向该库的 `DATABASE_URL`，`pnpm build` 后 `pnpm exec next start --hostname 127.0.0.1 --port 35055`，通过独立工具环境提供 Playwright，运行 [node tests/e2e/published-products.cjs](../../../tests/e2e/published-products.cjs)。只对一次性空库运行，每次新建；先失败于总数 3 而非 1，修复后四种身份通过。匿名与顾客管理请求分别 401/403，两类管理员可查看三件和单独筛选草稿，后台列表能显示草稿，公开结果均仅一件。草稿和归档商品详情与实时 GET 404，页面不显示商品。
- `pnpm type-check`、`pnpm lint:check`（0 错误、286 警告）、`pnpm exec jest --runInBand --silent`（购物车隔离库 86 项，另在货币库单跑 `currency.integration` 6 项）、`node tests/e2e/cart-sync.cjs`、`openspec validate --all --strict --no-interactive` 通过。
- 本项在先，按总览顺序模拟合入其余 22 项至 [#52](https://github.com/durunsong/yoyo_mall/pull/52) `4cec8af209294b74b0ba8cc017b38d3f51751871`，无冲突。在临时集成快照以 `tests/e2e/batch.py` 的 `CASES` 运行时补入 `visibility: (35055, published-products)`，再执行 `run([], False)`：仓库 24 条迁移、构建、183 项 Jest、19 组浏览器通过；另跑 `python3 tests/e2e/batch.py --only variant recovery --early-paid` 两组通过。支付均为模拟，不是渠道或线上验收。未经部署验证，不关闭 #14。
