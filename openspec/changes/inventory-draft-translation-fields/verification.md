## B1 草稿盘点验证

`main` `13469ab9de0f7e9d18ca3ae6c84a6d9b3f231100` + A1 `5b6f7dda6bad75c764b171bd92d0d85d57a9e88a`，验收代码 `c108fd9ea8cbd6b8fb0693d841afa88bcc3d52d9`。本项只依赖 A1；与 A3 另做 `git merge-tree --write-tree` 无冲突，非全链路实跑。用户明确不使用 `engineering-standards`，案例路径、版本不适用。遵循项目 AGENTS、Next.js 16.3.3 本地文档和现有 requireAdmin / Serializable / coverage 模式。环境 Node 22.23.2、pnpm 9.15.9、OpenSpec 2.5.0、Docker 29.9.2 PostgreSQL 18.1、Playwright 1.61.1 + Chrome。

- `pnpm exec jest --runInBand src/lib/server/catalog-inventory.test.ts`：先缺适配器，初版暴露 SKU 上下文泄漏；补测又发现指定源语言时单项和全量修订不一致、未知来源被算过期。统一字段声明、白名单、来源与版本计算后 3/3。单资源查询断言限定商品 ID、take 和翻译资源键；补样例适配器覆盖缺译、过期及编辑定位。
- `python3 tests/e2e/batch.py --only home catalog visibility` 包含迁移、schema diff、`pnpm build`。首次并跑 home/catalog 达 160 秒上限，visibility 通过。单跑 catalog 暴露既有双语搜索在客户端接管前填入、提交缺 search；参照 variant-selection 等待会话响应，保留业务断言。旧过期译文样本用真实旧文哈希，非法版本另测待确认。`--only home`（55374875c64a8b4efb9342e055546d9d2328b521，仅比最终代码少搜索测试等待）、`--only catalog visibility`（最终版本）退出 0。
- `tests/e2e/published-products.cjs` 调用 `draft-inventory.cjs`：真实管理员编辑后保持 DRAFT，匿名/普通账号 401/403；公开 4 项仅 2 项已发布，默认和定向读一致，草稿不入分母。游标、非法范围 400、禁止越权发布、库存和重排不改源版本、删除规格后 409、390px 键盘定位并保存候选通过。旧中英首页、审核与商品搜索回归通过。没有迁移或生产数据操作；独立单项读写与全局覆盖率入口并存，自动任务与跨项验收分别由后续 C/F3 承担。
- `pnpm type-check`、`pnpm lint:check`（193 警告、0 错误）、`node scripts/check-storefront-i18n.cjs`（551）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（258/258）、`openspec validate inventory-draft-translation-fields --strict`、`openspec validate --all --strict`（70/70）、差异与 UTF-8 均通过。未单跑数据库集成 Jest。
