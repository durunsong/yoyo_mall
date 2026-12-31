## C2 交付与验收

基于 `main` `c4e1e3dd1a3d5676162ede4ec071ff1225a4f9b9` 和 C1 `2b2f9aa8e32b293f60442ca068a4b092a5b9b719`，验收代码 `dc91333f40c874aedbed7328c970edbc997a1a69`。按用户要求不使用 `engineering-standards`，路径和版本不适用。采用项目 AGENTS、Next.js 16.3.3 对应本地指南、现有 Prisma 事务/审计和隔离 E2E。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、Docker 29.9.2、PostgreSQL 18.1、Playwright 1.61.1 + Chrome、OpenSpec 2.5.0。

- `translation-jobs.cjs` 隔离红测：浏览器筛选 65 个分类，原请求仅 30 个；修复后切换语言又出现两个生成按钮（重复组件键），改为独立键。双进程曾触发 P2034，现只有限重试数据库写回，不重发请求。页面只提交和查询，受限调度短批领取，按业务键去重，暂停、恢复、限次退避和租约过期分流。参见本 Change 的 `operations.md`。
- `pnpm db:generate`、`pnpm exec prisma validate`（隔离占位地址）、`python3 tests/e2e/batch.py --only catalog upgrade` 退出 0，含完整迁移、schema diff、`pnpm build`、升级两次、历史成功只读/旧未知隔离、备份还原。390px 键盘操作 `/admin/translations`，英语和日语各 65 个字段、重放、暂停后关闭浏览器、无授权和错误凭据均 401、受控 POST 和独立 Node 执行器。外发前及替身收到请求后分别 SIGKILL，加速租约到期并重启，两个进程并行执行。125 个待审、原文变更两条失效、人工锁一条、未知回执一条、429 一条三次封顶；未发布。核对 127 个不同请求键，仅限流项重复。新浏览器会话核对状态，CLI 空跑 0；日志中有被捕获并恢复的 Prisma 写冲突。旧中英文商品与分类、重试、B2/B3/C1 回归通过。
- `pnpm type-check`、`pnpm lint:check`（0 错误、192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（274/274）、`openspec validate run-durable-translation-jobs --strict` 和 `openspec validate --all --strict`（76/76）、diff 和编码检查通过。未单跑数据库集成 Jest。
- 未配置生产调度、未运行外部付费调用；只测本地合成替身。预算接口留给 C4，真实出站待 C1 授权并验收，不可据此开放付费调度。全流程归 F3。
