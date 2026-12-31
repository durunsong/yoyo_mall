## D3 同一商品分语言发布

验收代码 `65455886da709fa14744b85b2de00d29ea24d4f7`，集成 `main` `3a0a009f082f9b7a9741ea3aa5d286e2a05abbcb`、D2 `ccbf98712720c9ba53bbc4ca3f5d6e7301f99f99`、A3 `7b33bb265e9c72d899f5890f8edfc3eeee10c54f`。按用户豁免 engineering-standards，案例路径和版本不适用。遵循 AGENTS、Next.js 16.3.3 本地指南、既有上架条件和 D2 审核事务。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、隔离 Docker PostgreSQL 18.1、Playwright 1.61.1 / Chrome、OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/i18n/review.test.ts` 从缺少 productReleaseField 到 7 项通过。审查发现旧人工原语可能遮挡新稿，新增浏览器断言先复现缺少 SOURCE_CONFLICT，再保护人工内容、默认语言不同时同步来源镜像。读取已保存版本，确认时重新核对销售条件、修订及必填项；商品、译文、决定和刷新回执同事务，失败回滚。兼容未配置来源的旧双语店；在售原文改稿限名称、卖点和描述，不改变 SKU、库存或历史订单。
- `python3 tests/e2e/batch.py --only catalog visibility variant cart locale` 首次暴露 D2 旧测试直写在售原文被新门禁拦下，改为验证 409 后用第二管理员保存草稿并明确发布，再验证旧审核 STALE。集成后台错误恢复后 `pnpm build` 并在一次性数据库定向通过 D3。复用同一生产构建、串行重跑 batch.py 五组（外层超时 catalog 660 秒，其余 350 秒，不改应用超时或断言），cart/locale/variant/visibility 通过；catalog 发现 B3 留下另一版术语表，固定测试的 Black 规则。重跑一次旧锁表等待超时，再以新库重跑完整 catalog 通过，含 C3 故障回滚、D1、D2 和 D3。
- `tests/e2e/product-release.cjs`：390px 键盘新建棉质短袖，英日候选由管理 API 准备，原页手改日语；未发布匿名 404，缺项、中断、重放、只发布中英日、法语回退通过。匿名分类/列表/旧 ID 详情、切日语选择黑 M、购物车切语前后核对商品和规格 ID、数量、币价与库存；单独补法语不动日语。改颜色阻止旧版和不完整发布；在售保存、批量与直写防绕过、人工冲突、英文默认下发布中文、禁售和归档均通过。
- `pnpm type-check`、`pnpm lint:check`（192 警告，0 错误）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（301/301）、`openspec validate publish-multilingual-products --strict`、`openspec validate --all --strict`（87/87）、diff/UTF-8 通过。无新数据表，未跑独立集成 Jest、真实供应商或生产；C1 待授权，跨项验收归 F3。
