# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#17 让重复提交只生成一张有效订单](https://github.com/durunsong/yoyo_mall/issues/17) · `main` / C · `YO-SHOP-29a464d-15`

前置：[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)、[#11 confirm-checkout-quote](../confirm-checkout-quote/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/checkout-attempt/spec.md)

## 1. 建单防重

- [x] 1.1 补自动化回归：两行已确认报价被双击、双标签并发提交，成功响应丢失后再提交，断言请求最终返回相同订单号，两行各预留一次，事务失败不残留半单。先运行并记录未满足的断言或已有保护。
- [x] 1.2 以用户和 #11 同一次报价确认标识组成唯一键，由服务端复用同一尝试而非每次点击生成；在 #7 串行化事务一起写入订单、行预留和已接入的券占用，竞争后重读获胜结果。重跑本组用例，核实「建单防重」断言通过。
- [x] 1.3 只读盘点隔离历史样例，演练增加可空关联、唯一性保护和停写回退；验证重复旧记录不被合并或删除、旧单仍可补付。

## 2. 内容变更与复购

- [x] 2.1 补自动化回归：同键更换地址、数量或券，再独立确认一笔相同商品的新购买，断言变更被要求重新确认，合法新尝试可另建单，不能取得他人订单。先运行并记录未满足的断言或已有保护。
- [x] 2.2 保存规范化确认输入摘要，先核对身份与已有尝试，已提交的相同内容重读原结果；仅未提交尝试重新校验报价，避免过期掩盖已成功订单。重跑本组用例，核实「内容变更与复购」断言通过。

## 3. 支付登记恢复

- [x] 3.1 补自动化回归：并发初始化支付，渠道已受理而本地写入失败，客户端超时重试，断言仅一个有效意图、一条对应本地流水，结果不明时可核对且不另扣。先运行并记录未满足的断言或已有保护。
- [x] 3.2 持久化初始化进度，复用 `order:${order.id}` 幂等键并按渠道和流水 ID 唯一登记；外部请求置于短事务之外，未知结果先查渠道再补记，无法确认则暂停重发。重跑本组用例，核实「支付登记恢复」断言通过。

## 4. 集成验证

- [x] 4.1 隔离 PostgreSQL 并发执行 orders 和 create-intent，用支付替身注入提交前后断连、落库失败并验证旧单；与 #18 集成后在同一请求核对预留和券各一次。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

基于 #15 `0e3436e`（含 #7、#11、#13），目标 main `bd920c7`。与 #16 并行。先复现并发缺订单号、未知渠道结果被重新创建、登记故障触发两次调用和停写无效，修复后通过。

- AC1：隔离 PostgreSQL 18.1，三次并发同键同单，两行分别持有 1/2。Chrome `shipping.cjs` 真实确认页提交后丢响应，重试返回 200 且为原 114 USD 订单；另跑 reservations、variant-selection、reviews 通过。
- AC2：顺序变化重读原单；改地址、数量、券返回 409，换账号不可读。独立再确认产生新单，停写时原尝试可读。
- AC3：故障约束阻止订单行写入后无残单，原报价可重试。测试替身并发只调用一次渠道；模拟受理后超时和本地登记失败，不明确返回 409、核实后补记。迁移前后旧样例保持 1 单、2 流水、1 组重复 ID；另测单一老流水可继续、重复流水暂停、停写生效。`prisma migrate diff --exit-code` 无差异。
- `pnpm exec prisma validate`、`pnpm type-check`、`pnpm build` 通过，`pnpm exec eslint src --no-fix` 0 错误、275 警告，双语检查 521 处与缺键故障注入通过。`pnpm exec jest --runInBand --silent` 及独立分库 101+6+6+6+7+1+3+4=134 通过。[ #18 券占用](https://github.com/durunsong/yoyo_mall/issues/18) 基于本项 `ed31273` 联调，reservations.integration 9/9 通过：两个用户争最后名额并同键重发，仅一单一份预留，处理中仍持有，重复成功仅核销一次；#27 承担整链及授权 Stripe 实测，当前未调用真实渠道。
