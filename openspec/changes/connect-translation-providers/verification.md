## C1 翻译服务验收（真实外发未授权，草稿 PR）

目标 `main` `13469ab9de0f7e9d18ca3ae6c84a6d9b3f231100` + B3 `608fe3a096629791b86fd14ff904207ad88cfae0`，验收代码 `60fc5d0f97556a0bddeba6fca505561b61af7233`，与 A3 的 `git merge-tree --write-tree` 无冲突。按用户要求不使用 `engineering-standards`，案例路径和版本不适用；遵循 AGENTS、Next.js 16.3.3 本地文档、仓库 Prisma 事务、权限及审计约定。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、OpenSpec 2.5.0、Docker 29.9.2、PostgreSQL 18.1、Playwright 1.61.1 + Chrome。

- 接入仅服务端可配置的快速与精翻受管网关（参见 Change 内 `gateways.md`，非任意厂商直连）。默认不外发；按语言和模块选单一路径；仅超级管理员可改策略、试译。记录用量和回执，写入候选而非发布。外发前标记未知，超时后同任务重试与另起同源批次均不再发。只有已知来源语可发往网关。
- `pnpm exec jest --runInBand src/lib/i18n/draft-protection.test.ts src/lib/server/translation-providers.test.ts` 先复现数字明文和数字开头 SKU 仅遮挡首位，再验证数字/型号掩码、白名单、来源/目标、乱序对齐、错语标识、重复、漏项、额外字段和未授权默认关闭。目标语标识校验不替代人工语言质量审核。
- `pnpm db:generate`、`pnpm exec prisma validate`（隔离占位 URL）、`python3 tests/e2e/batch.py --only catalog upgrade` 退出 0，包含迁移、schema diff、存量二次部署与 `pnpm build`。`translation-services.cjs` 从真实管理端 390px 键盘登录、切策略并试译合成小样；`/api/admin/translations/tasks` 实测手动和记忆命中不外呼、快速与精翻各自路由、只产待审稿、401/403、修订 409、隐私拦截、限流、错语、缺行、损坏、未知回执和重复请求。中英文商品与 B2、B3 回归通过。
- `pnpm type-check`、`pnpm lint:check`（193 警告、0 错误）、`node scripts/check-storefront-i18n.cjs`（551）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（268/268）、`openspec validate connect-translation-providers --strict`、`openspec validate --all --strict`（73/73）、diff 与 UTF-8 通过。未单跑数据库集成 Jest。
- **未验**：全部供应商调用均为 loopback 替身，未读取真实凭据、连接真实服务或发生费用。3.3 的跨环境对比和 3.6 的实测待取得供应商测试环境、合成数据出站与费用授权后按接入说明完成。C2 可基于隔离契约继续，F3 不得把这些结果当作真实服务验收。
