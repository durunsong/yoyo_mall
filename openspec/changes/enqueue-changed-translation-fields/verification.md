## C3 交付与实跑

基于 `main` `a93afa39a33516bccdff8aca581a6f3aaf7230c0` 和 C2 `528bb8bbcf19260a126617470e031f32da5b2d14`，验收代码 `5328e277e5091d05fac8c0914748e935bcc46cc9`。按用户明确要求不使用 `engineering-standards`，案例路径与版本不适用。按 AGENTS、Next.js 16.3.3 本地指南、Prisma 事务与既有审计、隔离 E2E 验证。Node 22.23.2 / pnpm 9.15.9 / Prisma 5.22 / Docker 29.9.2 / PostgreSQL 18.1 / Playwright 1.61.1 + Chrome / OpenSpec 2.5.0。

- `tests/e2e/translation-changes.cjs` 红测：创建后 `pendingIntents` 期望 1、实际 undefined。商品创建、修改、导入与复制在保存事务写入按语言和源版本去重的准备记录，在售文案另存，后台执行器可暂停展开、恢复及补偿。参见 `operations.md`。故障注入发现延迟约束回滚仍返回成功，现事务内强制检查，失败返回 500 且无幽灵任务。
- `pnpm db:generate`、`pnpm exec prisma validate`（占位本机地址）、`python3 tests/e2e/batch.py --only catalog legacy visibility upgrade` 通过。包括 `pnpm build`、迁移、schema diff、旧版快照与恢复。扩充后的 catalog 曾超 160 秒，单组限时改为 300 秒。同步 main 后修正整行链接查找、等待可用按钮再键盘提交，四组重跑均通过。P0001 为主动注入的事务失败。
- 390px 进入 `/admin/products`，键盘创建草稿、重开、新会话检查，手动发起及重放。模拟网关挂起时库存仍能提交；非文案零增量，单改描述或 alt 各仅英语、日语两条，复用英语的两市场不翻倍，停用法语不入队。核对人工锁、晚到、复制导入、调度中断再启动、在售隔离及中英文顾客页未泄漏。未调用真实付费服务，C1 外发仍需授权。完整上架与跨市场验收分别由 D3、F3 负责。
- `pnpm type-check`、`pnpm lint:check`（0 错误、192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（276/276）、`openspec validate enqueue-changed-translation-fields --strict` 和 `openspec validate --all --strict`（78/78）、diff 与 UTF-8 检查通过。未另跑数据库集成 Jest。
