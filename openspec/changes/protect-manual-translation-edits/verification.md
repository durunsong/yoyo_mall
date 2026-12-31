## B2 人工修订保护验收

`main` `13469ab9de0f7e9d18ca3ae6c84a6d9b3f231100` + B1 `3ccf942d0b9fa48d5f0fa2129ebb7ab92462847e`，验收代码 `38e38fc2568295bc8e71e0bc91e0a0c8996fd453`。与 A3 的 `git merge-tree --write-tree` 无冲突，不代表跨项实跑。按用户要求不使用 `engineering-standards`，案例路径和版本不适用。使用仓库 AGENTS、Next.js 16.3.3 本地文档、现有授权、Serializable 事务及审计机制。Node 22.23.2，pnpm 9.15.9，Prisma 5.22，OpenSpec 2.5.0，Docker 29.9.2 / PostgreSQL 18.1，Playwright 1.61.1 + Chrome。

- `pnpm exec jest --runInBand src/lib/i18n/review.test.ts` 先观察到已锁机器稿允许发布（null 而非 LOCKED），修复后 3/3。目录保存、导入、审核和异步写回防止过时修订覆盖；人工稿和旧线上值有操作前快照，跨源历史仅恢复到候选。
- `pnpm db:generate`、隔离占位 URL 的 `pnpm exec prisma validate`、`python3 tests/e2e/batch.py --only upgrade` 通过。旧草稿、历史、既有订单两次部署后保持，旧快照可恢复，未知来源默认保护。
- `python3 tests/e2e/batch.py --only catalog home upgrade` 首次并跑超时；重试发现审核面板选择器同时匹配两种语言、home 端口暂时占用。限定 ja-JP 后分跑 `--only catalog upgrade`、`--only home`（含迁移、schema diff、`pnpm build`）。`tests/e2e/translation-drafts.cjs` 调用 `translation-protection.cjs`，双管理员真实商品入口、390px 键盘审核，匿名 401、旧修订 409、迟到写回 STALE、重复提交、受保护发布拒绝、英文不变、源文修改后重新确认、解锁不发布、注入恢复写失败整笔回滚、恢复新增决定及跨源草稿通过。旧中英文商品与首页回归通过。AI 仅用本地隔离服务，未操作生产。全链路归 F3。
- `pnpm type-check`、`pnpm lint:check`（193 警告、0 错误）、`node scripts/check-storefront-i18n.cjs`（551）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（259/259）、`openspec validate protect-manual-translation-edits --strict`、`openspec validate --all --strict`（71/71）、差异与 UTF-8 检查通过。未另跑数据库集成 Jest。
