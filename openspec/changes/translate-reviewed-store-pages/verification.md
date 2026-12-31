## E3 导航、帮助和政策

验收代码 `82623745aeff05fcc49e00b6cb61f1c33ab8465c`，`main` `3a0a009f082f9b7a9741ea3aa5d286e2a05abbcb`，集成 E2 `5d1a81356cc8abafe75049525a22cd1066fb1b65`。按用户要求不使用 engineering-standards，案例路径和版本不适用；遵循项目 AGENTS、Next 16.3.3 本地指南、D2 审核与 D4 扫描规则。Node 22.23.2 / pnpm 9.15.9 / Prisma 5.22 / Docker PostgreSQL 18.1 / Chrome + Playwright 1.61.1 / OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/server/store-service.test.ts` 首次 5 绿 1 红：日语审批稿返回 undefined；绑定修订后 6/6。`src/lib/i18n/draft-protection.test.ts` 先暴露未知来源可生成，再拦截。迁移 04900 四个可空来源字段，不为旧稿虚构审批；普通页面绑定 slug、原版本和图片，正文、标题及必要 alt 齐备才展示；政策不走通用发布，保存版本须单独批准。`pnpm db:generate`、隔离 `pnpm exec prisma validate`、`python3 tests/e2e/batch.py --only upgrade` 通过。
- `python3 tests/e2e/batch.py --only support indexing` 修复旧目录缺失后通过。补预览后 `python3 tests/e2e/batch.py --only support indexing catalog` 迁移、结构对比、pnpm build、indexing 和 backfill 通过，support 完成断言后退出超出 160 秒，catalog 原 SKU 筛选等待超时，整组失败。复用此构建、新隔离库按 batch.py 串行执行 support、catalog、backfill（外层 350/660 秒，业务断言不变）全部通过；C3 test rollback 为预期故障注入。
- `tests/e2e/localized-store-pages.cjs`、`service-worker.cjs`：15 字段、320/1024/1920、键盘、双管理会话及游客，旧中英文地址和 GB 日语页面、隐藏链接、图片、待审隔离、批量拒绝、撤回、源版过期与回退阻断；回环仅接收遮蔽合成正文，联系信息拦截。依旧使用 requireAdmin 权限而非新增角色；扩展页需可追溯的中英来源；无真实外发，无生产操作，跨项验收归 F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误，192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（308/308）、`openspec validate translate-reviewed-store-pages --strict`、`openspec validate --all --strict`（91/91）、差异和 UTF-8 检查通过。
