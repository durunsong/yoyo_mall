# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#15 开放首评并统一公开评价统计](https://github.com/durunsong/yoyo_mall/issues/15) · `main` / B · `YO-SHOP-29a464d-13`

前置：[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/published-product-reviews/spec.md)

## 1. 首评入口

- [x] 1.1 补自动化回归：已送达订单含两件商品，选择其中无评价的一行并提交首评，断言定位正确商品，首评刷新可见；关闭评价后无提交入口。先运行并记录未满足的断言或已有保护。
- [x] 1.2 空态仍挂载可用表单，订单操作按行链接到商品评价区；界面与提交端沿用评价开关和登录检查。重跑本组用例，核实「首评入口」断言通过。

## 2. 重复与已购

- [x] 2.1 补自动化回归：无送达记录用户提交后断网重试，另一个已送达用户评价，断言失败保留输入，重试不重复计数，仅实际符合条件的用户标为已购。先运行并记录未满足的断言或已有保护。
- [x] 2.2 沿用 Review 的商品与用户唯一约束，复用服务端 DELIVERED 订单行核对，重复冲突时取已有结果而非前端累加。重跑本组用例，核实「重复与已购」断言通过。

## 3. 全量公开聚合

- [x] 3.1 补自动化回归：商品有 25 条公开与 2 条非公开不同评分，翻页并按星筛选，断言卡片、详情和列表总数均为 25，均分与分布一致，非公开正文不可见。先运行并记录未满足的断言或已有保护。
- [x] 3.2 共享 isPublished 条件计算总数、均分和分星计数，正文单独筛选与分页，不用截取的评论样本计算均分。重跑本组用例，核实「全量公开聚合」断言通过。

## 4. 集成验证

- [x] 4.1 对评价路由、商品查询和订单行链接运行 Jest，分别使用零评价商品和 25 条公开加 2 条非公开样例，验证中英文键盘提交与失败重试。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

基于 #14 `d1c9fe8`，目标 main `bd920c7`。`reviews.integration` 先复现订单行无链接、并发重试失败、只统计样本三处断言失败，修复后 3/3 通过。

- AC1：隔离库 PostgreSQL 18.1 和 `tests/e2e/reviews.cjs` 实测英文桌面、中文 390px 键盘。两商品已送达订单进入第二行首评，省略标题提交 4 星，写库后丢响应保留输入；重试并刷新仅一条已购评价。并发未购用户只写一条且未认证。
- AC2：25 公开 + 2 隐藏，卡片、详情、评价列表均为 4.2/25；第二页再筛一星为 5 条，全局分布不变，页面与接口无隐藏正文。
- AC3：开关关闭无订单行和详情入口，POST 403；隐藏评价重试 409 不重新发布。修复空态中文回归后，storefront-localization、catalog、variant-selection 全通过。
- `pnpm exec prisma validate`、`pnpm type-check`、`pnpm build` 通过；`pnpm exec eslint src --no-fix` 0 错误、273 警告。`node scripts/check-storefront-i18n.cjs` 520 处，缺键注入正确失败。`pnpm exec jest --runInBand --silent` 与分库回归 101 + 6 + 6 + 6 + 5 + 1 + 3 = 128 通过。整链验收仍由 #27 承担。
