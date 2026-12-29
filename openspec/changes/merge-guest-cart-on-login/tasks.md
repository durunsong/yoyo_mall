# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#12 支持游客加购与登录合并](https://github.com/durunsong/yoyo_mall/issues/12) · `main` / B · `YO-SHOP-29a464d-10`

前置：[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/guest-cart/spec.md)

## 1. 游客草稿

- [x] 1.1 补自动化回归：从首页、列表、详情加入 A 与规格 B，刷新后点结算并取消登录，断言购物车内容保留且可修改，游客不能直接建单。先运行并记录未满足的断言或已有保护。
- [x] 1.2 在共享加购和 CartSync 区分游客与账户状态，仅持久化商品、规格、数量及必要同步标识，不在未认证时清空草稿。重跑本组用例，核实「游客草稿」断言通过。

## 2. 登录合并

- [x] 2.1 补自动化回归：账户已有 A 一件，游客加入 A 两件和 B 一件，合并后断网再重发，断言服务端 A 三件、B 一件，重放数量不变，确认成功才清对应草稿。先运行并记录未满足的断言或已有保护。
- [x] 2.2 扩展现有同步接口，兼容原入口；同事务记录合并批次并复用 #5 原子写入，重试读取已提交结果而非重复加量。重跑本组用例，核实「登录合并」断言通过。
- [x] 2.3 在隔离库演练新增合并凭据和暂停合并，验证已提交批次可查原结果、未确认草稿保留且不会交给另一账户。

## 3. 变更提示与隔离

- [x] 3.1 补自动化回归：登录校价发现异常后退出并用另一账户登录，断言显示差异并允许调整或重试，另一账户不显示原账户数据，登录直接加购正常。先运行并记录未满足的断言或已有保护。
- [x] 3.2 以服务端重新定价和库存检查生成确认列表，缺旧价依据也要求核对；按会话隔离未决合并和迟到响应，退出清除账户视图。重跑本组用例，核实「变更提示与隔离」断言通过。

## 4. 集成验证

- [x] 4.1 扩展 cart/client、cart-store 和 /api/cart/sync 路由回归，测试首页、列表、详情、登录取消、断网重发、两账户切换及未认证建单拒绝。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 执行证据

- 基线 `bd920c7d980e4eabe607c62f9de1fdca589d7f06` + [首页 PR #33](https://github.com/durunsong/yoyo_mall/pull/33) 的集成版本 `2c8c031e768fd51ca3c4bb23e9d1de15624428ab`。原同步接口没有 review/匿名预览且无草稿，`pnpm exec jest --runInBand --silent cart.integration cart-sync.test` 新增三例先失败，后 11/11。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、PostgreSQL 18.1；`pnpm exec jest --runInBand --silent` 按 address/cart/currency/reserve 分库共 97+5+6+6 通过。包含两规格、两账户、同批次并发重放、改价、缺货和失效拒绝。`pnpm type-check`、`pnpm build`、`pnpm exec prisma validate`、双语 484 处及故障注入通过；ESLint 0 错误、276 警告。
- Chrome 本地生产构建 `tests/e2e/{guest-cart,cart-sync,storefront-home,storefront-localization}.cjs` 通过。首页、列表、详情键盘加购三次 → 减一 → 刷新、取消登录仍两件，匿名建单 401。登录时校价，12 变 13 重新核对；模拟提交成功后丢响应，重试账户 1 + 游客 2 = 3；退出切换账户为空。规格真实选择控件由 [#13](https://github.com/durunsong/yoyo_mall/issues/13) 接入，本项通过接口实测不同规格分行，整链路交 [#27](https://github.com/durunsong/yoyo_mall/issues/27)。
- 新增 SQL 仅应用于隔离库，`prisma migrate diff --exit-code` 无差异。未授权生产执行。`PAUSE_GUEST_CART_MERGE=1` 实测暂停新批次仍可重读既有回执；保留回执和未确认草稿，不删除已合并商品。匿名预览只读；账户批次按用户锁串行，批次 ID 全局唯一并校验归属与选择摘要；旧无批次入口保留，不能把它当作可重放的新合并请求。
