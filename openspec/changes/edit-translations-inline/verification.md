## D1 交付与实跑

基线 `main` `0bb11a504d4b3aa00ddf9bb7eb83a58639da9a91`；C3 `99336889335de159ddb12d26182601c9a4c3597e`，C4 `0bfebb95441d9a78a6e3979a6a9fd8be9fe436a7`，验收代码 `311b319176f12116d27b8a13a423ea39296f7a0b`。用户豁免 `engineering-standards`，案例路径和版本不适用。依据 AGENTS、Next.js 16.3.3 本地指南。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、Docker PostgreSQL 18.1、Playwright 1.61.1 + Chrome、OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/app/admin/products/catalog-editor.test.tsx` 起初找不到分类候选框。商品/分类现共用逐字段编辑区。测试验证晚到候选不覆盖输入、焦点、切语保护及放弃后恢复。翻译中心和旧目录编辑器仍可用，同一资源键和锁，不迁移数据。同步 main 的输入宽度与共享 ListSearch。
- `python3 tests/e2e/batch.py --only catalog variant reserve` 含迁移、schema diff、`pnpm build`，三组通过。首轮 C4 展开预算后没出现输入框，改为等翻译中心数据已显示再用键盘展开，原命令重跑通过。P0001 为 C3 事务回滚故障注入。含旧中英文、分类/商品发布与撤回、规格、库存和定时上架回归。
- `tests/e2e/translation-inline.cjs`：390px 键盘添加有库存、颜色和尺码的商品，一键只建一条 DRAFT，匿名详情 404、搜索空。英日法三语、延迟本机替身、法语停用手填、注入一次明确拒绝的限流项后点击单项重试并确认对应 key 成功、单项重译；价格和库存未存输入保留。新浏览器上下文按 id 重开仍为人工锁定的日语名，320/1024/1920px 核对候选框位置；重置后关闭自动、保存下一草稿无意图。未调用真实外部服务；C1 仍待授权。按语言审核/上架及全流程归 D2、D3、F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误、192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（279/279）、`openspec validate edit-translations-inline --strict`、`openspec validate --all --strict`（81/81）、diff 与 UTF-8 检查通过。未另跑数据库集成 Jest。
