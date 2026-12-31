## B3 已审记忆与术语验收

`main` `13469ab9de0f7e9d18ca3ae6c84a6d9b3f231100` + B2 `740c46714bd9b64b45e2fbe366dc6a0d56ef1670`，验收代码 `f4ded03e5756667e72a74d1340c18ee5033bd9c8`。与 A3 的 `git merge-tree --write-tree` 无冲突，不代替 F3 联调。用户指定不使用 `engineering-standards`，案例路径与版本不适用。依据 AGENTS、Next.js 16.3.3 本地文档、仓库权限与审计模式。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、OpenSpec 2.5.0、Docker 29.9.2、PostgreSQL 18.1、Playwright 1.61.1 + Chrome。

- `pnpm exec jest --runInBand src/lib/i18n/draft-protection.test.ts`：先观察到属性值不允许准备、XL 与自定义词仍明文；补测又发现部分重叠规则未冲突。修复后 5/5。`translation-memory.test.ts` 验证来源语、目标语、语境、变量、策略修订和关停。仅为有明确源语言且已审核发布的决定建立索引，历史无法证明审核策略的不猜、不追溯覆盖。`YOYO_TRANSLATION_MEMORY=off` 停用新增规则与记忆读取，固定保护保留。
- `pnpm db:generate`、`pnpm exec prisma validate`（占位隔离 URL）、`python3 tests/e2e/batch.py --only catalog upgrade` 及 `--only home`（含迁移、schema diff、`pnpm build`）。单组诊断中修复了隐藏面板重复定位、属性名和值共享资源标识的用例定位问题；首次完整 catalog 发现独立搜索别名误当原文翻译，修复后复测。旧版受保护草稿、决定和订单升级不变。
- `tests/e2e/translation-memory.cjs` 接入 `translation-drafts.cjs`：管理员 390px 键盘维护保留与指定词，商品名与颜色实页预检，跨商品复用 Black 到待审及任务生成，实际 loopback 计数增量为 0；系列和日语不命中，型号、变量、标签被改时 400；修订后旧预检 409、重叠规则显示编号、停用带审计、第二管理会话线上值未变，旧候选不能通过。先解锁再生成，保留 B2 的历史锁定候选防发布与迟到写回回归。无供应商外发或生产操作。
- `pnpm type-check`、`pnpm lint:check`（193 警告、0 错误）、`node scripts/check-storefront-i18n.cjs`（551）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（263/263）、`openspec validate reuse-reviewed-translations --strict`、`openspec validate --all --strict`（72/72）、差异与 UTF-8 通过。未单跑数据库集成 Jest。
