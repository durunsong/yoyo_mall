## A2 语言包交付与验证

基线 `main` `13469ab9de0f7e9d18ca3ae6c84a6d9b3f231100`，包含 A1 `5b6f7dda6bad75c764b171bd92d0d85d57a9e88a`，验收代码 `cff03a164e2b7e8bb0dff0da298e4e634e01d0c5`，后续只更新任务和本记录。用户明确不使用 `engineering-standards`，案例路径、版本不适用。按项目 AGENTS、Next.js 16.3.3 本地文档、鉴权/审计模式和 Change 实施。环境 Node 22.23.2、pnpm 9.15.9、OpenSpec 2.5.0、Docker 29.9.2 PostgreSQL 18.1、Playwright 1.61.1 + Chrome。

- 迁移 `20261231003900_runtime_language_packs` 新增不可变内容和发布指针；导入/预览限管理员，校验命名空间、关键键和占位符，支持缺项下载、回退、历史恢复、修订号冲突及审计。首屏只下发当前语种的顾客端词典，按请求固定版本，公开词典按命名空间响应。旧中英沿用内置文件。静态检查按文件、表达式摘要和出现次数限定旧例外；两个触发 Next lint 的后台站内链接改为 Link。
- RED：`pnpm exec jest --runInBand src/lib/i18n/language-pack.test.ts` 初始模块不存在；浏览器 `--only locale` 找不到“管理语言包 fr-FR”；原静态脚本未拦截硬编码。回归曾暴露未知地址 200、内部重写日语首屏错误，已改为动态首页和代理检查。
- GREEN：`python3 tests/e2e/batch.py --only locale cart settings` 三组退出 0。`tests/e2e/language-packs.cjs` 在同一次 `pnpm build` 隔离服务上，390px 管理员键盘导入、拒绝错变量/缺结算键/损坏 JSON、匿名 401 和普通用户 403、预览和缺项导出、未开放 404；匿名窗口日法 SSR、刷新、单命名空间下载、购物车菜单切语、结算登录弹窗、法语缺项回退中文，换版前后、过期 409 和恢复原版对照通过。样本以英文模板填充完整键集，替换可观察日法文案，不代表全站自然语言翻译质量；无外部翻译调用。动态商品链接归 A3，业务内容及生成、全链路分别归后续项和 F3。
- `pnpm db:generate`、隔离占位连接 `pnpm exec prisma validate`、`python3 tests/e2e/batch.py --only upgrade` 通过；迁移、重复执行、备份恢复的旧商品/库存/购物车/订单快照一致。未修改生产数据库。
- `pnpm type-check`、`pnpm lint:check`（0 错误 193 警告）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（75 套 257 项）、`node scripts/check-storefront-i18n.cjs`（551 处）通过；追加 `--simulate-hardcoded` 和 `--simulate-missing` 均按预期退出 1。`openspec validate publish-runtime-language-packs --strict` 及 `openspec validate --all --strict`（70/70）、暂存差异和 UTF-8 无 BOM/替换字符检查通过。未跑不相关全库集成组。
