## A2 · 翻译商品分类与规格

[总览 #55](https://github.com/durunsong/yoyo_mall/issues/55) · [子项 #58](https://github.com/durunsong/yoyo_mall/issues/58) · 先合并 [A1 #95](https://github.com/durunsong/yoyo_mall/pull/95)，再合并本项，之后接 A3、A7 和 B3。基线 `main` bbf35959b6eddd831f654e921e5652aa15930ae2；联调包含 A1 `cefb41948640ee60477c250a3d98a5e12aece1b7`，A2 验收版本为本记录随附的代码。未合入前目标分支差异包含上游提交。

- `/admin/products` 分类和商品编辑框按语言预览，保存草稿或发布增量。仅允许本商品关联字段；事务内检查原文和译文修订版本。商品、分类、规格、属性和图片按稳定身份取译文，不改订单、评论或金额。图片重排不再重建 ID。原文未知时不猜源语言。
- 先应用新增表迁移，旧库无表读原文。源语经人工确认后运行 `pnpm exec tsx scripts/confirm-catalog-source.ts product ID zh-CN`（分类用 category），默认只计数，追加 `--apply` 才写入；应先核实整个实体及其子字段同属该语言，混合语料不批量确认。重跑保留人工译文。回退时暂停写入、恢复旧应用，保留译表。未做生产操作。

## 验收

- 先复现 `/admin/products` 缺少译文入口、隔离库已有英文译文仍读出家具、书架、白色，以及重排后图片 ID 和 Front view 丢失。修复后三项复测通过。另以临时旧库插入书架、SKU BILLY、价格 55，重放迁移并隐藏及恢复新表，旧值和恢复后的译文均一致。
- `tests/e2e/catalog-language.cjs` 经后台登录、键盘与 390px 编辑 Furniture、IKEA BILLY Bookcase、White、属性、卖点、描述、SEO、图片。中英分类与列表、详情、实时规格保持同一 ID、BILLY-W、59、可用量 6、评价原文。补录两轮、草稿隔离、清空、越界字段整批回滚、过期 409、图片重排、停用与下架均通过。匿名和顾客写入分别 401、403。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、临时 PostgreSQL 18.1、Playwright 1.62.1 / 本机 Chrome。`python3 tests/e2e/batch.py --only jest catalog variant legacy visibility indexing home` 退出 0，生产构建、schema 对照、247 项分库 Jest、6 组浏览器通过。`pnpm type-check`、`pnpm lint:check`（0 错误、205 警告）、`node scripts/check-storefront-i18n.cjs`（527 处两语）、`openspec validate --all --strict`（31/31）通过。
- 按用户授权不使用 engineering-standards，无外部案例路径及版本。依仓库规范、安装版 Next 国际化和路由指南执行。跨语搜索另见 [#59](https://github.com/durunsong/yoyo_mall/issues/59)，完整 E2E 交 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。
