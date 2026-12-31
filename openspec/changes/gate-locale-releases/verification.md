## D2 发布门禁、恢复与补偿

验收代码 `422e92023dc1644b6fea43134ec222f83298e090`，集成 `main` `9de95a574da28ed6d70afeef312da7138c00b0fa` 和 D1 `e221241c2ac13cc0a3db9bef05267538e48b0573`。用户明确豁免 `engineering-standards`，案例路径和版本不适用；按 AGENTS、Next.js 16.3.3 本地指南和现有审核契约。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、Docker 本机一次性 PostgreSQL 18.1、Playwright 1.61.1 / Chrome、OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/i18n/review.test.ts` 先复现 payment:card 应为 POLICY 却返回 null，再通过 6 项。对齐人工旧入口和审核页，发布/恢复按资源与语言事务提交；刷新回执与决定同事务。迁移、补偿和默认关闭的图片 alt 规则见同目录 operations.md。同步主线后台骨架屏时保留鉴权服务端入口、动态语种和搜索输入。
- `python3 tests/e2e/batch.py --only home catalog support upgrade` 首轮 upgrade/home/support 通过，catalog 登录抢在水合前；等待会话响应。并发重跑有整组超时和锁表重试超时。同步主线后以相同 batch.py 在进程内串行执行（外层 catalog 660 秒、其他 350 秒，不改断言、应用或数据库超时），`pnpm build`、迁移、结构对照、升级及 home/support 通过。catalog 发现隐藏的旧预算面板与当前面板同名，只定位可见面板后复用同一生产构建、全新数据库重跑整个 catalog 通过。P0001 为 C3 预期回滚注入，不是线上异常。
- `tests/e2e/translation-review.cjs`、`translation-release.cjs`：两管理员、390px 键盘操作，缺名英文组整体 REQUIRED、日语独立成功，重放仅一个决定；旧入口已驳回/过期/未审批拒绝，并发修改后整组 STALE；新匿名会话读到 湯のみ → 茶わん → 湯のみ，覆盖率、历史和恢复决定核对通过；模拟刷新确认写失败，面板补偿到 0；仅显式授权的图片 alt 自动上线。旧中英、政策拒绝、装修快照、搜索和历史订单回归通过。
- `pnpm db:generate`、占位连接 `pnpm exec prisma validate`、`pnpm type-check`、`pnpm lint:check`（192 警告、0 错误）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（291/291）、`openspec validate gate-locale-releases --strict` 和 `openspec validate --all --strict`（83/83）、diff/UTF-8 通过。未模拟 Next 引擎宕机，未跑独立集成 Jest、真实供应商或生产；C1 外发仍待授权，跨项验收归 F3。
