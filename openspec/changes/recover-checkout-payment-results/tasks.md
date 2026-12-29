# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#22 恢复支付回跳和补付并保护新购物车](https://github.com/durunsong/yoyo_mall/issues/22) · `main` / E · `YO-SHOP-29a464d-20`

前置：[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)、[#19 complete-order-history](../complete-order-history/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/payment-recovery/spec.md)

## 1. 真实回跳

- [x] 1.1 补自动化回归：访问 /checkout/success 时通知尚未到达，随后成功并刷新空车页面，断言处理中只查单不提示再付，确认收款后显示订单号和查单入口，刷新不跳空车。先运行并记录未满足的断言或已有保护。
- [x] 1.2 提供实际返回路由并携带可恢复的订单引用，复用 #19 归属查询和 #20 实际状态；优先判断结果模式，再运行普通空车逻辑，禁止信任返回参数宣称的成功。重跑本组用例，核实「真实回跳」断言通过。

## 2. 旧单补付

- [x] 2.1 补自动化回归：下单 A 后加入 B，再由账户进入 /checkout?orderId=…，完成、取消或重放，断言只展示 A 的冻结内容，B 始终保留，旧单不会重复创建。先运行并记录未满足的断言或已有保护。
- [x] 2.2 把补付与新购分为两种上下文，补付只读订单行、地址与原币金额，移除清空再回填车的路径，补付不触发整车清理。重跑本组用例，核实「旧单补付」断言通过。

## 3. 普通订单清理

- [x] 3.1 补自动化回归：付款期间另一标签追加相同 SKU，回跳重复且首次清理失败，断言新增数量和无关行保留，清理可恢复，订单与扣款均不重复。先运行并记录未满足的断言或已有保护。
- [x] 3.2 以 #5 确认行 ID 和购买数量记录来源，核实支付后同事务条件扣除并写订单清理标记，删除重加的新行不匹配；重试只执行未完成清理。重跑本组用例，核实「普通订单清理」断言通过。
- [x] 3.3 检查旧单无来源行及新单清理中断的兼容路径，确认停用自动清理后仍能查到已付订单，单独重试不会再次收款。

## 4. 恢复与可操作性

- [x] 4.1 补自动化回归：缺少订单引用、访问非本人订单、登录过期或请求超时，断言提供安全查单、重新登录或重试，保留可恢复输入，键盘不被遮挡。先运行并记录未满足的断言或已有保护。
- [x] 4.2 在结算布局减少重复悬浮入口，恢复只保留非支付敏感输入，重新认证后重新校验归属，不把通信失败当作拒付。重跑本组用例，核实「恢复与可操作性」断言通过。

## 5. 集成验证

- [x] 5.1 模拟 SDK 直接返回、外部回跳、通知早晚和登录过期，运行结算、结果页及购物车路由测试；中英文手机软键盘和桌面键盘检查遮挡与焦点。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 5.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 本地验收

main `bd920c7` + #21 `8fac07f`。`currency.integration` 先发现 USD、JPY 均缺来源 ID，结果路由原先不存在，Chrome 旧构建缺少查询入口，处理中账户仍展示补付链接。新增列只在 PostgreSQL 18.1 临时库演练，diff 无差异。

- AC1：`tests/e2e/recovery.cjs` Chrome 从英文账户键盘进入原单，只读冻结的 A、地址与 USD 20；SDK 替身先拒付再成功返回，验证 return_url 携订单引用，伪成功参数无效、清除附加参数。处理中无补付入口，模拟迟到收款更新后轮询显示原单号，空车刷新可查。未连接真实 Stripe。
- AC2：补付、取消和重放保留 B。真实结果接口与隔离库模拟清理写入失败，显示已支付并允许重试；两次并发恢复只减已购 1，余 2，不再请求渠道。删除重加、旧单无来源和 PAUSE_CART_CLEANUP=1 均保留购物车。
- AC3：非本人 404、过期 401、缺引用与通信中断可重试。中文及英文 390 宽视口高度 844 缩至 450 模拟软键盘，检查输入框焦点及命中点；非实体手机。另跑 Chrome history、shipping、cart-sync 通过。
- `pnpm exec jest --runInBand --silent` 分库 153 通过，Prisma validate、`pnpm type-check`、`pnpm build`、双语 537 处及缺键注入通过。`pnpm exec eslint src --no-fix` 0 错误、274 警告。整链归 #27。

### 2026-12-29 · 5.1 部署配置与结账复验

- 基于 `main` 的 `2de43d8` 和 #35 的 `ecea2bc`。仅设旧名 `STRIPE_PUBLIC_KEY` 的构建在修复前未向浏览器传入测试标记，`pnpm exec jest --runInBand --silent src/lib/deployment/build-script.test.ts` 先失败。修复后 4/4 通过，含两种显式配置优先、正式与预览隔离、误填私钥与格式错误。#27 的生产构建 Chrome 另核对 SDK 收到的参数。
- 按 #27 的隔离运行方式在本分支重放 21 条迁移，`pnpm build`、分库 `pnpm exec jest --runInBand --silent` 共 160 通过，Chrome shipping、cart-sync、history、recovery 全部通过。复验曾遇并发端口占用、登录后刷新打断后台跳转、回跳规范化尚未完成：串行运行不同分支，等待真实页面刷新及规范 URL，仍检查订单快照与伪成功参数无效。`pnpm type-check`、`pnpm lint:check`（0 错误、270 警告）、Prisma 校验、双语 537 处及 OpenSpec 严格校验通过。仅使用本地夹具，未验证外部渠道。
