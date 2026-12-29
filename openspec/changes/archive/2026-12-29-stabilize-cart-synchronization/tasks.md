# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#5 保证购物车恢复与并发改量一致](https://github.com/durunsong/yoyo_mall/issues/5) · `main` / A · `YO-SHOP-29a464d-03`

前置：无，可独立开始。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/cart-synchronization/spec.md)

## 1. 恢复就绪

- [x] 1.1 补自动化回归：登录后慢速进入结算，首次加载失败，重试返回已有商品 A，断言未就绪不跳空车；能重试并看到 A，只有确认空车才出现选购入口。先运行并记录未满足的断言或已有保护。
- [x] 1.2 用 Zustand 共享恢复中、就绪、同步中和可重试失败状态；按会话隔离结果，避免失败也设置就绪。重跑本组用例，核实「恢复就绪」断言通过。

## 2. 同规格并发

- [x] 2.1 补自动化回归：两个标签同时向无规格商品各加一件，再分别加入不同规格和超量商品，断言无规格只有一行且增加两件，其他规格分行，超量被拒绝。先运行并记录未满足的断言或已有保护。
- [x] 2.2 针对 PostgreSQL 空 variantId 补无规格行的条件唯一约束，保留已有复合唯一键；事务内校验可售量并原子递增，冲突重读而非覆盖。重跑本组用例，核实「同规格并发」断言通过。
- [x] 2.3 用有重复空规格行和无冲突两套历史夹具演练约束上线；确认冲突可报告且不会自动删行，正常数据重放写入仍唯一。

## 3. 改量与删除确认

- [x] 3.1 补自动化回归：抽屉连续改量、删除并立即结算，期间断网或旧响应迟到，断言结算等同步成功；失败恢复已确认值并允许重试，刷新后各入口一致。先运行并记录未满足的断言或已有保护。
- [x] 3.2 沿用 PUT/DELETE，按行排序请求并拦截过时响应，冲突或结果不明先重新拉取，避免盲重放增量；抽屉、整车和结算共用就绪判断。重跑本组用例，核实「改量与删除确认」断言通过。

## 4. 集成验证

- [x] 4.1 扩展 cart-store、cart/client、CartSync 和购物车路由测试，隔离 PostgreSQL 并发发请求，两个标签页核对角标、抽屉与整车。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

- 需求无硬前置；实现为避免重复修改商品加购、购物车币种和结算，基于 [PR #28](https://github.com/durunsong/yoyo_mall/pull/28) 的 `68bf197` 联调，先合该项。Node 22.23.2、pnpm 9.15.9、PostgreSQL 18.1，隔离数据库 `yoyo_cart_test`。先 `pnpm exec prisma db push --skip-generate` 建空库，再用 psql 执行 `20261228000100_unique_cart_without_variant/migration.sql`（仅 db push 不会安装部分索引）。`YOYO_CART_TEST=1 pnpm exec jest --runInBand --silent` 启用路由并发用例。支付测试要求单独隔离库，不混用数据库。
- AC1：Chrome 本地生产构建，临时测试顾客通过注册接口建号、登录弹窗登录。在 `/checkout` 拦截首次购物车读取模拟断网，未提前跳转；重试出现 A。另一标签删除后才回到空车，刷新仍为空。旧账户迟到和失败重试由 CartSync 测试覆盖。
- AC2：修复前余量 3 时四个 POST 全部成功，旧数量发 PUT 也成功；修复后只有三次成功，独立规格各累加两次，超量失败，过期改量及删除返回 409。冲突库中一组重复行令迁移明确报错，执行前后均为三条空规格行；另一无冲突库索引创建成功。未改线上数据；上线需先盘点，冲突须单独核对，回退保留唯一约束。
- AC3：同一浏览器两标签在真实商品页同时加购，角标和抽屉均为 2，慢 PUT 期间无结算入口，完成后另一标签整车为 3。再加一件超库存仍为 3。过期读、写后快照期间再次收到变更、断网不重放 POST 和按序删除均有 Jest 回归。跨项支付后清车与游客合并不在本项。
- 审查后补测：慢写期间另一标签原先仍可提交，使用同源 Web Locks 串行化改量与结算核对/提交，BroadcastChannel 通知另一页等待。无 Web Locks 时仍有服务端数量条件和提交前复读，但不能保证跨页签写入屏障。无规格库存的受跟踪规格不借用主商品库存；沿用建单与 PUT 单行上限 100。规格选择 UI 属 #13。
- 最终复验：`pnpm type-check`、`pnpm build`、`pnpm exec eslint src --no-fix`（0 错误、290 警告）、OpenSpec 严格校验均通过。购物车库 82 例通过；另在 `yoyo_currency_test` 开启 `YOYO_CURRENCY_TEST=1` 单跑 `currency.integration` 其余 6 例通过。浏览器脚本 `node tests/e2e/cart-sync.cjs` 通过：调用环境提供 Playwright 与 Chrome，需本地认证开启、服务监听 127.0.0.1:35005 且与脚本同用隔离库。未新增应用依赖。

## 合入复验（2026-12-29）

[PR #30](https://github.com/durunsong/yoyo_mall/pull/30) 合入 [`main` 的 `bd920c7`](https://github.com/durunsong/yoyo_mall/commit/bd920c7d980e4eabe607c62f9de1fdca589d7f06)。合入时源提交 `3f1949b93cb88aa6e54179a5e009eea3dd43b0ad` 是第二父提交，两个提交的 Git 树完全相同。见[批次合入核对](../../../shopping-fulfillment-review-2026-12-29.md)及[主规格](../../../specs/cart-synchronization/spec.md)。

- Node 22.23.2、pnpm 9.15.9、PostgreSQL 18.1 和 Playwright 1.62.1，Chrome 双页签。`pnpm type-check` 和 `pnpm build` 退出 0。隔离空库执行 `pnpm exec prisma db push --skip-generate` 后单独应用无规格唯一索引 SQL，不使用既有业务库。
- `YOYO_CART_TEST=1 pnpm exec jest --runInBand --silent` 通过 82 项。另一个独立库执行 `YOYO_CURRENCY_TEST=1 pnpm exec jest --runInBand --silent currency.integration` 通过其余 6 项。专项复跑 cart-sync、cart-store、cart/client 的 11 项已包含在 82 项内。
- 先仅在启动服务时启用认证，`/cart` 首次复跑显示空车。`src/app/layout.tsx` 在静态构建时确定是否启用会话；`src/components/providers/auth-provider.tsx` 关闭认证时不加载会话。改为构建与启动均启用同一临时测试认证，原始 `node tests/e2e/cart-sync.cjs` 退出 0，未放宽断言。最终临时库容器 `7aa97ca034a8` 已清理。
- AC1：断网后停留在结算页，重试读到 A，删除后刷新仍为空。AC2：两标签同时加购后角标及抽屉均为 2，分规格、库存和过期写入由路由集成用例验证。AC3：慢写时禁止按旧数量结算，另一标签更新为 3，超库存后仍为 3，删除后另一标签正确跳到空车。游客合并和付款后清车不属于本项。
