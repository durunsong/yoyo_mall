# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#10 修复账户切换时的设置页渲染](https://github.com/durunsong/yoyo_mall/issues/10) · `main` / A · `YO-SHOP-29a464d-08`

前置：无，可独立开始。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/account-settings-session/spec.md)

## 1. 会话切换

- [x] 1.1 补自动化回归：依次加载、认证、退出并重新登录，断言正确显示骨架、表单及原未登录去向，不出现 Hook 数量错误。先运行并记录未满足的断言或已有保护。
- [x] 1.2 将依赖会话的派生值移到无条件调用路径或纯展示组件，保留原登录行为，避免在提前返回后调用 useMemo。重跑本组用例，核实「会话切换」断言通过。

## 2. 资料隔离

- [x] 2.1 补自动化回归：切换用户时前一次请求迟到，新资料首次加载失败后重试，断言不显示上一用户内容，重试仅显示当前用户信息。先运行并记录未满足的断言或已有保护。
- [x] 2.2 随会话变更清理展示数据并忽略旧请求结果，分开处理失败和未登录，避免使用缓存表单冒充新资料。重跑本组用例，核实「资料隔离」断言通过。

## 3. 只读门禁

- [x] 3.1 补自动化回归：以包含条件 Hook 的受控样例运行只读检查并与合法样例比较，断言错误样例返回非零，合法样例通过，检查前后工作差异不变。先运行并记录未满足的断言或已有保护。
- [x] 3.2 在 eslint.config.mjs 恢复 rules-of-hooks 错误级别，package.json 增加不带修复的检查入口，保留现有显式修复能力。重跑本组用例，核实「只读门禁」断言通过。

## 4. 集成验证

- [x] 4.1 扩展现有 account/settings/page.test.tsx，复跑设置页并检查中英文键盘操作；对只读 lint 前后的 git diff 做一致性比较。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

- 基线 `29a464d`，Node 22.23.2、pnpm 9.15.9、Next 16.3.3，离线锁定依赖。无新依赖或认证接口变更。
- AC1：同挂载回归先复现 `Rendered more hooks than during the previous render`；修复后覆盖会话加载、认证、退出回首页、重新登录及未认证 SSR。
- AC2：旧请求迟到、用户 ID 不匹配、失败和重试均已运行。以本地生产构建打开 `/account/settings`，在隔离 Chrome 中模拟慢会话和首次资料 503，中文及英文均通过 Tab 聚焦和 Enter 重试，仅展示当前用户信息。未连接真实账户服务。
- AC3：条件 Hook 由退出码 0 变为 1，合法对照为 0。`pnpm lint:check` 前后 `git diff` 字节一致，0 错误、294 条存量警告，未进行全仓自动修复。
- `pnpm exec jest --runInBand --silent` 31 套件 58 用例通过；`pnpm type-check`、`pnpm build` 通过。购物与履约端到端验收归 #27。

## Main verification · 2026-12-29

- [PR #29](https://github.com/durunsong/yoyo_mall/pull/29) 合入 [main · 71e34de](https://github.com/durunsong/yoyo_mall/commit/71e34dee2f2aa1a18ec5154fde7738982121bac2)，第二父提交为 `durunsong/yoyo_mall:codex/10-stabilize-account-settings-rendering` 的 `35c0b78215f5c5e73ad28f19bb7921c2723319c9`。复验直接检出该合入提交，使用 Node 22.23.2、pnpm 9.15.9 和一次性 PostgreSQL 18.1，未读写线上数据。
- AC1、AC2：[页面回归](https://github.com/durunsong/yoyo_mall/blob/71e34dee2f2aa1a18ec5154fde7738982121bac2/src/app/account/settings/page.test.tsx) 通过。Chrome 打开 `/account/settings`，拦截会话请求直至出现加载状态，首次资料返回 503；中文、英文均能用 Tab 定位重试按钮，Enter 后第二次请求显示当前用户邮箱，页面错误为零。使用模拟会话与资料响应，不代表真实账户服务联调。
- AC3：[Hook 正反例](https://github.com/durunsong/yoyo_mall/blob/71e34dee2f2aa1a18ec5154fde7738982121bac2/src/app/account/settings/hooks-lint.test.ts) 通过。`pnpm lint:check` 为 0 错误、286 警告，前后 `git diff` 均为空。
- `pnpm build`、`pnpm type-check` 通过。`pnpm exec jest --runInBand --silent` 在购物车库通过 86 例；切换币种专库运行 `currency.integration` 补齐另 6 例，共 92 例。`node tests/e2e/cart-sync.cjs` 双标签回归通过，临时库已清理。批次全流程仍归 [#27](https://github.com/durunsong/yoyo_mall/issues/27)。
