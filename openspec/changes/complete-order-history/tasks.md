# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#19 在账户中查全订单并核对金额](https://github.com/durunsong/yoyo_mall/issues/19) · `main` / C · `YO-SHOP-29a464d-17`

前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/customer-order-history/spec.md)

## 1. 跨页查找

- [x] 1.1 补自动化回归：顾客有 23 单，另一用户一单，切标签并搜末页单号及商品，断言无搜索时全部始终为 23，可查末页目标且无遗漏、重复或他人订单。先运行并记录未满足的断言或已有保护。
- [x] 1.2 沿用 GET 分页和 statusGroups，先按用户约束，订单号与订单行商品快照在分页前搜索；总数和分组不套当前标签，界面标明搜索范围，排序追加 ID 作为稳定次序。重跑本组用例，核实「跨页查找」断言通过。

## 2. 原币详情

- [x] 2.1 补自动化回归：切换默认币种后查看混合币种旧单和待付单，断言每单仍显示其历史原币金额，继续付款、物流、评价入口可用。先运行并记录未满足的断言或已有保护。
- [x] 2.2 列表和详情都传 Order.currency 和原金额给 #3 格式化逻辑，#6 仅控制语言，不从默认币种反推订单价格。重跑本组用例，核实「原币详情」断言通过。

## 3. 导航和恢复

- [x] 3.1 补自动化回归：快速切换筛选，进入详情返回，遇到空结果或查询超时，断言恢复原页和位置，空结果可重置，超时保留条件重试。先运行并记录未满足的断言或已有保护。
- [x] 3.2 将查询和页码保存在导航状态中，忽略已过时的响应；空态与错误分开，保留已有关联操作目标。重跑本组用例，核实「导航和恢复」断言通过。

## 4. 集成验证

- [x] 4.1 运行账户列表、详情和 GET /api/orders 测试，23 单加他人一单验证所有页的 ID 集合、状态总数及中英文手机和桌面返回行为。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

基于 #18 `1319286`，目标 main `bd920c7`。`history.integration` 先复现当前标签总数覆盖全部、历史快照缺失、分数页码放行。补测字符串快照，验证修复后能跨页找到，并兼容损坏的历史文本。Prisma 5 不支持 JSON 路径不区分大小写匹配，使用绑定参数的 PostgreSQL 商品名查询，先限制当前用户。

- AC1：隔离 PostgreSQL 18.1，23 单和其他账户 1 单。同时间稳定分页无重复遗漏，状态分组不受当前标签影响，末页单号与商品快照均可查，跨账户不可读。
- AC2：`tests/e2e/history.cjs` 英文桌面与中文 390px 键盘，店铺改 EUR 后 USD / JPY 旧单仍按原币显示，第二页 JPY 1,200 详情一致；核查补付链接、发货标签和 reviews 评价入口。未改资金状态。
- AC3：进详情返回第二页原卡片，空结果重置，快速切换待付款/发货不被旧响应覆盖，超时保留条件重试。Chrome 另跑 reviews、shipping 通过。
- `pnpm exec prisma validate`、`pnpm type-check`、`pnpm build` 通过；`pnpm exec eslint src --no-fix` 0 错误、275 警告；双语检查 532 处及缺键注入通过。`pnpm exec jest --runInBand --silent` 及各独立测试库共 141 通过。整链验收交 #27。
