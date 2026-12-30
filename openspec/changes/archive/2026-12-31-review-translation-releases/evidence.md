## D3 · 审核发布并恢复翻译版本

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），实际基线 [D2 #118](https://github.com/durunsong/yoyo_mall/pull/118) `4576290a41ccbdec2a66e0fb65ed21cf93f0c81c`，按总览先合 D2 及其前置，含 [C3 #112](https://github.com/durunsong/yoyo_mall/pull/112)、[C4 #113](https://github.com/durunsong/yoyo_mall/pull/113)、[C7 #116](https://github.com/durunsong/yoyo_mall/pull/116)。跨项复测归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/translations` 预览与审核：对照原文、线上、候选及字段变化，最多 30 项逐字段串行化复核。审批、驳回、发布、恢复各自写决定和审计，失败按项提示。`/api/admin/translations/review` 只收字段键与版本，不采信客户端发布正文。手工单字段核对并发布同样保留决策。按来源与语言限制恢复，恢复产生新记录。政策必须先在业务入口审批相同内容，页面须已有目标发布版且没有未处理草稿。
- 商品、搜索配置、运营文案和页面走原数据源；定时首页的模块和横幅仅按快照 ID 叠加选中的译文，原始快照不改写。管理预览、前台和盘点使用同一读取逻辑。增量迁移 `20261230002500_translation_decisions`，先迁移后部署，回退时保留决策与已发布内容，快照叠加依赖新读版本；隔离旧库 821e5c9cc704 试迁移回滚、重放两读 0 行，旧品 USD 12、库存 7、预留 3 不变。未压测大目录或大量历史版本。
- 红灯：未审和未批政策未拦截，审核接口 404。`tests/e2e/translation-review.cjs` 从注册登录、英文键盘和中文手机入口验收：驳回、原文过期、未批政策和越权拒绝；一次 2 成功 1 失败；仅发布英文商品名和 GB 轮播替代文字，搜索列表、API 和市场预览一致，中文、未选按钮、历史订单及原快照不变。恢复后搜索与覆盖率同步；另查页面仅改标题、未发正文阻断、搜索提示回读。`translation-drafts.cjs` 串联待审 AI 候选 → 审核 → 发布。测试中定位可见的预览面板，避免匹配隐藏布局。
- 用户免用 engineering-standards，无外部案例或 SHA。遵循项目规范及安装版 Next 16.3.3 Route Handlers、revalidatePath、Server and Client Components。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。未访问生产、实付或外发邮件。
- `python3 tests/e2e/batch.py --only jest locale home catalog support` 批次 8964c9572833 迁移对照、生产构建、322 项 Jest、4 组 Chrome 均通过。最后仅调整预览路由换行，再跑 `pnpm exec prettier --check`（相关模块）、`pnpm type-check`、`pnpm lint:check`（0 错 193 警告）、`node scripts/check-storefront-i18n.cjs`（530 处）、隔离构建和 home 审核定向浏览器（538754ee4e8e），均退出 0，隔离库已清理。
