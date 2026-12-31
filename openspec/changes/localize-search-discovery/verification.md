## E1 配置搜索与多语召回

验收代码 `6fcf9a0268db23ce34f28c647edfc5559210461b`，基线 `main` `3a0a009f082f9b7a9741ea3aa5d286e2a05abbcb`，D3 `05510706d3c43ef9cefd659a15a13c5fdb67d189` + D4 `53304b9824fa6f9c57dd86124b780f2348c67f63`。用户豁免 engineering-standards，案例路径与版本不适用。沿用 AGENTS、Next.js 16.3.3 指南、D2 组事务与 D4 扫描。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、Docker PostgreSQL 18.1、Playwright 1.61.1 / Chrome、OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/products/prompts.test.ts` 先复现日语缺译却带出英文，再通过 4 项。中英文旧契约不变；新增语种按条目 ID、意图、市场和源文版本读取，仅显示可售、已发布且有效内容。重排不改变目标。原页与译文互斥编辑，冲突拒绝。顾客只查本地发布数据，无独立翻译索引需要重建。
- `python3 tests/e2e/batch.py --only catalog indexing legacy` 首轮与已有市场样本重名，修复后完整重跑通过（含迁移、结构比对、pnpm build、backfill）。`tests/e2e/localized-search.cjs`：旧无 ID 中英数据，历史扫描 7 条，后台保存中文配置触发 7 次隔离替身调用；手改日语并保护、审核、发布，320/1024/1920 检查；键盘切英日及三类跳转、日语别名和译名/英文/SKU 对应同一商品，未审与禁售不出现，FI/IS 推荐隔离，搜索点击统计、旧接口无 ID 重排、409 歧义、恢复后新会话及 API、停用归档通过，调用数仍为 7。含 `search-prompts.cjs`、`bilingual-search.cjs`、`market-discovery.cjs` 和 D3；C3 的 P0001 为预期注入。
- `pnpm type-check`、`pnpm lint:check`（192 警告、0 错误）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（304/304，补齐旧清单 mock）、`openspec validate localize-search-discovery --strict`、`openspec validate --all --strict`（89/89）、diff 与 UTF-8 检查通过。未变更数据模型，未跑独立集成 Jest、生产或真实翻译；旧配置源为中英两语，日语包为测试样本。C1 仍待授权，跨项验收归 F3。
