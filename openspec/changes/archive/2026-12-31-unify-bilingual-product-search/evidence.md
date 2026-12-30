## A3 · 让中英文搜索命中同一商品

合并顺序：[A1 #95](https://github.com/durunsong/yoyo_mall/pull/95) → [A2 #96](https://github.com/durunsong/yoyo_mall/pull/96) → 本项 → [A4 #60](https://github.com/durunsong/yoyo_mall/issues/60)。`main` 基线 bbf35959b6eddd831f654e921e5652aa15930ae2，联调包含 A2 `9e06d26ff42003ee0b3146aa244bd773a2fd4e00`。上游合入前差异含前置提交。

- `/products` 和公开 `/api/products` 共用查询。原文、已发布中英名称、描述、卖点、搜索别名和在用规格 SKU 通过商品 ID 归并；分类、库存和价格先过滤，精确 SKU 优先，稳定排序后分页。管理查询单独鉴权。公开默认页长由 20 对齐到 10，显式 limit 和管理默认 20 保持；空页总页数与页面一致为 1。
- 后台在商品译文编辑中维护搜索别名，不作为公开字段返回。无新增迁移，旧库无译表仍按原文搜索。沿用 PostgreSQL 包含匹配，大目录的命中 ID 集合未压测；不做全局同义词和请求时翻译。

## 验收与复跑

- 先在隔离 PostgreSQL 复现译名预期 1 实际 0，修复后 `catalog.integration` 3/3；`%`、`_` 按字面处理，草稿、停用规格和下架商品不命中。首次切语样本只发布英文，按回退规则仍显示英文；改为管理员显式发布两语后复测成功。
- `tests/e2e/bilingual-search.cjs`：后台录入 BILLY 书架 / BILLY Bookcase、别名 bookshelf。桌面英文键盘和 390px 中文触屏都从首页和列表分别搜索三词，同一在售 ID、总数 1；FURN-9 优先于更便宜的 FURN-90。原文、译名和别名多重匹配 BILLY 时两页各一件、总数 2，切语、后退、刷新保持筛选；空态可清除，锁表报错后可重试。匿名写入 401，四种读权限和旧库通过。全链路复用交 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、临时 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`python3 tests/e2e/batch.py --only jest catalog visibility legacy` 退出 0，迁移对照、生产构建、249 项分库 Jest、3 组浏览器通过。`pnpm type-check`、`pnpm lint:check`（0 错误、203 警告）、`node scripts/check-storefront-i18n.cjs`（527 处两语）、`openspec validate --all --strict`（32/32）通过。
- 按用户最新指示不使用 engineering-standards，无外部案例和版本。依据仓库规范及安装版 Next 国际化、路由与查询参数指南执行。未触及生产。
