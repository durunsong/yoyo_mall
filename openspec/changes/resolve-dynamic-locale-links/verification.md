## A3 多语言链接与索引验证

基线 `main` `13469ab9de0f7e9d18ca3ae6c84a6d9b3f231100`，包含 A1、A2 `e07d63e8d1b00246624becebae8d0ffa2fdccc51`，验收代码 `f22945c44471f399fa7c472844f953a37c57df58`。用户明确不使用 `engineering-standards`，案例路径与版本不适用。遵循项目 AGENTS、Next.js 16.3.3 本地 proxy 和 App Router 文档、现有公开资源与私有路由规则。Node 22.23.2、pnpm 9.15.9、OpenSpec 2.5.0、Docker 29.9.2、PostgreSQL 18.1、Playwright 1.61.1 + Chrome，隔离数据，无生产操作。

- `pnpm exec jest --runInBand src/lib/i18n/storefront.test.ts` 先失败：日语路径切换后仍保留原前缀和旧 lang。统一路径识别、参数保留与偏好切换，修复测试环境无 URLSearchParams.size 的兼容问题；连同 catalog-links 7/7。动态路由复用现有页面；索引仅公开就绪的资源版本，目录异常与不存在分开处理。
- `python3 tests/e2e/batch.py --only locale indexing catalog` 包含迁移检查和 `pnpm build`。indexing 通过（含 404/503）；并发运行另两组超时，分别 `--only locale`、`--only catalog` 最终均退出 0。catalog 单独首次在原双语搜索筛选超时，同代码重跑成功；保留并发时限及搜索用例间歇性风险。
- `tests/e2e/language-publication.cjs` 调用 `dynamic-links.cjs`：旧商品 ID → 键盘切日语 slug，选中 Sky、搜索、重复 tag、页码与 US.USD 一致；刷新、后退、390px 匿名直达、SSR/水合、canonical/OG、登录回跳、购物车和后台返回、预取不写偏好、旧中文链接、分类/自定义页/活动页通过。日语撤出 sitemap 后英文仍可用，预览法语不公开，未知语言/停用无跳转 404 noindex，归档商品 404。浏览器无翻译请求。未调用真实翻译服务；完整跨项验收属于 F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误、193 警告）、`node scripts/check-storefront-i18n.cjs`（551）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（258/258）、`openspec validate resolve-dynamic-locale-links --strict`、`openspec validate --all --strict`（71/71）、暂存差异与 UTF-8 检查通过。本项无模型变更，未单跑数据库集成 Jest 或生产升级。
