## D2 · 批量生成受保护的 AI 翻译草稿

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合 [D1 #117](https://github.com/durunsong/yoyo_mall/pull/117) 及其前置，实际基线 `f8e72bf449acaf7a6fbf914961ae7f52915ea18f`。发布与恢复交给 [D3 #81](https://github.com/durunsong/yoyo_mall/issues/81)，跨项复测归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/products` 商品及分类译文、翻译中心与字段编辑入口按所选目标语言显示待生成数量；限在用、缺译或过期的白名单文案，单批同一目标语言最多 30 项。服务端重取原文，遮蔽品牌、SKU、型号、专名、变量、标签，校验结构与片段数量和顺序。仅写待审候选，原手工发布路径不放行待审稿。服务默认关闭，未授权真实供应商，只有本机隔离 catalog 测试开关与库名、地址同时匹配时才启用回环替身，禁止重定向；未验证付费模型质量、供应商负载或生产调度。
- `20261230002400_translation_tasks` 增表，先迁移再部署，回退应用保留记录。隔离旧库 c880b055c212 试迁移、回滚、重放两读新表均 0 行，旧品 USD 12、库存 7、预留 3 不变。按操作者、批次、字段、原文及修订核对重放；逐条领取和落稿分事务审计，外部请求不持锁。翻译中心可续最近十个未完成批次，处理中断 30 秒后可再领取，旧响应不能覆盖新修订。
- 红灯：未保护的文本直传、过期项未选中、真实商品编辑器无生成入口。`tests/e2e/translation-drafts.cjs` 注册登录后从商品键盘提交英文 4 项，1 成功、缺片段/限流/超时各 1；人工修改其一后只补两项，成功项执行一次，人工稿和原线上值保留。中文手机分类批次、未执行续查、修改原文后的迟到响应、无权读写、无效键与重复提交、公开列表详情零调用均检查。`translation-coverage.cjs` 在非 catalog 库验证禁用时手工编辑和发布。
- 用户免用 engineering-standards，无外部案例或 SHA。依据项目规则与安装版 Next 16.3.3 Route Handlers、Server and Client Components、useSearchParams。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。未操作生产、实付或外发邮件。
- `pnpm type-check`、`pnpm lint:check`（0 错 193 警告）、`node scripts/check-storefront-i18n.cjs`（530 处）、`python3 tests/e2e/batch.py --only jest locale catalog home` 退出 0。批次 7a735c3151fb 迁移与结构对照、生产构建、320 项 Jest、3 组浏览器通过，已清理。
