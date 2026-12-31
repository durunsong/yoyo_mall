## E2 首页、装修版本及公告

验收代码 `7496524e7d247f6460208fd7f2e6b20652abaa10`，`main` `3a0a009f082f9b7a9741ea3aa5d286e2a05abbcb`，集成 E1 `2ca883aeb32d11132cfdf23dfe069ae8c838e548`。按用户要求不用 engineering-standards，案例路径和版本不适用；遵循项目 AGENTS、Next 16.3.3 本地指南及 D2/D4 约束。Node 22.23.2 / pnpm 9.15.9 / Prisma 5.22 / Docker PostgreSQL 18.1 / Chrome + Playwright 1.61.1 / OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/server/storefront-home.test.ts` 日语按钮回退 View 先红，修复后 8 项通过。`src/lib/i18n/announcement-window.test.ts` 从缺失排期逻辑到通过。有效期为 UTC 左闭右开；旧空值不限时。译文按稳定 ID、市场、版本和投放内容校验，不覆盖原布局。原页可编辑和预览，前台只读有效发布数据。
- `pnpm db:generate`、隔离 `pnpm exec prisma validate`、`python3 tests/e2e/batch.py --only upgrade` 通过。`python3 tests/e2e/batch.py --only home settings market_admin` 完成迁移、结构比对、pnpm build 和 home/settings/market_admin/reserve/refund/catalog/backfill；并行 analytics 超出 160 秒，整组退出 1。以同一构建、新隔离库单独串行重跑 analytics（同 batch.py 入口，外层 350 秒，不改业务断言）通过。市场样本先审核名称再发布卖点，SKU 改用带编号的标识，避免与译名重合；未放宽保护规则。
- `tests/e2e/merchandising.cjs`、`merchandising-worker.cjs` 和原装修用例：中英兼容，历史扫描，320/1024/1920、键盘修订日语按钮、时间预览，FI/IS 不同素材，公告改期，详情评价，链接与 alt，草稿隔离，重排与旧结果 STALE，新会话还原。仅回环替身；不触达生产和付费服务。跨模块上线链路留给 F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误、192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（306/306）、`openspec validate translate-versioned-merchandising --strict` 与 `openspec validate --all --strict`（90/90）、差异及 UTF-8 检查通过。
