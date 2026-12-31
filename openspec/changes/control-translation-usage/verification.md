## C4 交付与实跑

`main` `a93afa39a33516bccdff8aca581a6f3aaf7230c0`，直接依赖 C2 `528bb8bbcf19260a126617470e031f32da5b2d14`，与 C3 共用任务接口，堆叠于 C3 `99336889335de159ddb12d26182601c9a4c3597e`，验收 `62fd32d317e407ad753bdb2c59418b74cebfaaa2`。用户豁免 `engineering-standards`，案例和版本不适用。依据项目 AGENTS、Next.js 16.3.3 本地指南和 Prisma 事务规范。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、Docker 29.9.2、PostgreSQL 18.1、Playwright 1.61.1 + Chrome、OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/server/translation-budget.test.ts` 红测：无硬限时错误领取为 running。修复后拒绝领取，覆盖 UTC 日月切换、重复发送回执仅结算一次和未知保留（模拟时钟与存储）。独立用量账、执行器与试译共用预留、按语言模块批次汇总、权限/审计及停滞提示。部署条件见 `operations.md`。
- `pnpm db:generate`、`pnpm exec prisma validate`（占位地址）和 `python3 tests/e2e/batch.py --only catalog home upgrade` 通过，包括 `pnpm build`、空库迁移、schema diff、旧库升级/恢复。首轮 home 超时，catalog 并发审核写回遇 PostgreSQL 40001（Prisma P2010）。只对序列化冲突有限重试数据库写回，不再发送供应商请求；原命令重跑三组通过。日志中 P0001 为 C3 故障注入。
- `tests/e2e/translation-usage.cjs`：390px 键盘 `/admin/translations`，超管配置、普通管理员 403、过期配置和跨账号批次 409。两个独立进程竞争仅余 100 units，只有一次调用、实际 7，试译也被阻断。原月未知预留可查且不混入本月。新会话刷新、调额、优先级、暂停恢复、停滞、注入一条已拒绝限流项后单项重试，累计 14，成功项未重跑。实跑 B3 复用、C1 未知、C2 双执行器锁与中断、C3 改稿、双语首页回归。真实费率、外部对账和生产开通未验证，未调用付费服务，C1 仍待授权，最终链路归 F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误、192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（278/278）、`openspec validate control-translation-usage --strict` 和 `openspec validate --all --strict`（79/79）、diff 和 UTF-8 检查通过。未另跑数据库集成 Jest。
