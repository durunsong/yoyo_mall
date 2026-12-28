# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#26 记录从商品曝光到支付退款的购买漏斗](https://github.com/durunsong/yoyo_mall/issues/26) · `main` / F · `YO-SHOP-29a464d-24`

前置：[#13 enable-variant-purchasing](../enable-variant-purchasing/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)、[#21 reconcile-refund-operations](../reconcile-refund-operations/proposal.md)、[#22 recover-checkout-payment-results](../recover-checkout-payment-results/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/shopping-funnel/spec.md)

## 1. 购物事件

- [x] 1.1 补自动化回归：浏览列表和详情、选规格、加购先失败后成功，进入结算确认报价，断言可分辨曝光、浏览、选规格、一次成功加购、开始结算与确认报价，含来源、设备、市场和币种。先运行并记录未满足的断言或已有保护。
- [x] 1.2 复用现有监测接入点，按会话、商品规格与动作标识去重，结算按尝试关联；从 #13 成功操作触发，不把渲染次数或点击当成功。重跑本组用例，核实「购物事件」断言通过。

## 2. 购买和退款

- [x] 2.1 补自动化回归：付款处理中刷新，成功后重放通知和回跳，再独立退款两次并重试第一笔，断言处理中购买数为零，最终一笔购买、两笔退款。先运行并记录未满足的断言或已有保护。
- [x] 2.2 仅从 #20、#21 已提交结果产生资金事件，购买按订单、退款按业务编号去重；#22 返回页不另记购买，分析失败不得回滚交易。重跑本组用例，核实「购买和退款」断言通过。

## 3. 指标可复算

- [x] 3.1 补自动化回归：同一币种四个详情会话中两者加购，两次结算尝试中一次成交，断言样例详情加购率与结算完成率均为 50%，可列出观察期、去重维度和分母。先运行并记录未满足的断言或已有保护。
- [x] 3.2 记录指标定义：同一观察窗口内浏览详情后成功加购同商品的会话占详情会话比，已收款尝试占开始结算尝试比；按市场和币种分组，空分母标无样本。重跑本组用例，核实「指标可复算」断言通过。

## 4. 隐私与降级

- [x] 4.1 补自动化回归：未授权、关闭统计、接收器缺失或上报超时，断言无同意不发送，错误不阻断交易；允许的事件不含姓名、地址、支付凭据或明细。先运行并记录未满足的断言或已有保护。
- [x] 4.2 隔离性能与业务事件，客户端和服务端均按许可、最小化标识与字段白名单构造载荷，不透传整份订单或回调；上报失败与业务事务解耦。重跑本组用例，核实「隐私与降级」断言通过。

## 5. 集成验证

- [x] 5.1 隔离事件接收器实跑列表至结果页及支付退款回调，复算两项比率，检查事件载荷、拒绝跟踪、接收器缺失与超时下的业务结果。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 5.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录（隔离数据）

- 前置 #25 `3acbdc6`，目标 main `bd920c7`。先运行 funnel 两套测试，路由和指标模块不存在；补实现后定向 3/3 通过。Node 22.23.2、pnpm 9.15.9、Next 16.3.3、PostgreSQL 18.1。新增迁移只在临时库执行。
- AC1：`NEXT_PUBLIC_SHOPPING_ANALYTICS=1 SHOPPING_ANALYTICS=1` 构建并启服务，`YOYO_FUNNEL_E2E=1 node --require tsx/cjs tests/e2e/variant-selection.cjs`。Chrome 从列表到详情，首次加购 503 没有成功事件；两个 SKU 各成功一次。相同订单在处理中回跳不报购买，模拟收款及重放、刷新两次、两个 USD 20 退款分别重放后，真实账本和接收器为一买两退。未请求真实支付渠道。
- AC2：管理员 GET `/api/shopping-events?from=2026-12-01&to=2027-01-01` 形式，UTC 半开区间，最长 366 天。按市场、原币列事件数与分子分母；浏览为 GLOBAL，确认时以订单市场归属结算尝试。详情会话随后成功加购同商品 2/4；开始结算的匿名尝试中收款 1/2；均为 50%，零分母为 null。浏览器另核对单会话两项均为 1。
- AC3：双开关默认关闭，访客主动选择后最多 24 小时内采集，过期不追加，撤销删除本次记录。白名单拒绝私有字段与伪造资金事件。拒绝/断网、重复详情请求延时 2.6 秒、处理中和撤销后重放均验证。分析在业务提交后尽力执行；接收器中断可能漏计，不作为财务依据。撤销测试改为等待 DELETE 204 后再查库；回跳断网测试等待错误提示再重试，避免误点处理中按钮。
- `pnpm exec prisma validate`、`pnpm type-check`、`pnpm build`、`pnpm exec eslint src --no-fix`（0 错误，271 警告）、双语 520 处及缺键注入、`pnpm exec jest --runInBand --silent`（110 + 分库 62）、Chrome variant-selection / recovery / analytics 最终均通过。整体验收交 #27。
