# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#21 按独立退款操作核对部分退款与全退](https://github.com/durunsong/yoyo_mall/issues/21) · `main` / D · `YO-SHOP-29a464d-19`

前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#17 deduplicate-checkout-attempts](../deduplicate-checkout-attempts/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/refund-operations/spec.md)

## 1. 独立操作与同笔重试

- [x] 1.1 补自动化回归：实收 USD 100，运营分别申请 20 和 20，重试第一笔，断言对应两笔渠道记录，成功累计 40，可退 60，后台确认界面显示原币、在途与可退。先运行并记录未满足的断言或已有保护。
- [x] 1.2 用明确确认表单代替弹框，提交前为本次操作固定业务编号，服务端校验权限并持久化唯一操作；渠道幂等按该编号而非金额，重试同号必须核对输入。重跑本组用例，核实「独立操作与同笔重试」断言通过。
- [x] 1.3 隔离演练先读后写的兼容切换，验证旧累计与新流水不会重复入账；历史来源不明或仅有金额无操作编号时不触发新退款。

## 2. 可退余额

- [x] 2.1 补自动化回归：并发申请超过剩余金额，另试零额、非法精度和明确失败，断言非法请求不到渠道，在途占用但不算成功，仅明确失败释放，合计不超实收。先运行并记录未满足的断言或已有保护。
- [x] 2.2 以 #3 最小单位扩展 getRefundMinorUnits，按支付串行校验实收减成功减在途，同事务占额后再调用渠道；超时保留占用，先按操作查单，不确定不重发。重跑本组用例，核实「可退余额」断言通过。

## 3. 通知与全退

- [x] 3.1 补自动化回归：剩余 60 全退时先到通知，模拟本地响应写入失败并重放旧通知，断言成功退完才显示已退款，乱序或重试不重复，历史记录不再累计。先运行并记录未满足的断言或已有保护。
- [x] 3.2 响应和 webhook 按渠道退款 ID 与业务号归并，同事务重算成功累计和全退状态；charge.refunded 缺明细先查渠道，不把累计通知直接叠加，保留原始实收和时间。重跑本组用例，核实「通知与全退」断言通过。
- [x] 3.3 保留每笔渠道成功退款的事件时间和原币金额，以跨期补到、重放通知验证 #25 可逐笔回对，不能用通知收到时间改写原归期。

## 4. 集成验证

- [x] 4.1 在隔离库运行 refund、后台表单、退款路由和 webhook 测试，模拟并发、超时、先通知和后通知、本地提交失败；与 #20 共用入口回归支付事件未受影响。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

基于 #20 `0804ecc` / main `bd920c7`，Node 22 + PostgreSQL 18.1 隔离库。新增表先行，旧 metadata 只读，缺实收或仅有旧累计不推算、不再申请。`PAUSE_REFUNDS=1` 停新申请，通知和同号核对继续。查单超过 100 条、缺操作凭据或渠道不明不重发，交运营按支付号人工核对。无成功时间的查单只计累计，不推定归期；等可信事件补齐。

- AC1：`refund.integration` 先 5 失败（重试第一笔误计 60），修复后 5 通过。两次 20 独立、同号重试仍 40，余 60；提前通知、旧通知及全退只提交一次，保留原实收日期。后台 `tests/e2e/refund.cjs` 先缺少原币可退字段，修复后实际 Chrome 登录、填 20、二次确认、断网同号重试、在途 20、余 80。此浏览器用例使用隔离响应夹具，真实写入口另由 Jest 驱动。
- AC2：并发申请 70 仅一笔入渠道，失败释放，超时保持占用；无权限、非法精度、零额、旧累计、同号改值不发退款。
- AC3：本地全退更新故障整笔回滚，重放恢复，跨期重复不改日期；charge 缺明细先查。与 #20 复跑 confirm、webhook、currency、transition，签名判断与支付/退款分发通过。渠道均为测试替身，真实 Stripe 留 #27。
- `pnpm exec jest --runInBand --silent` 分库共 150 通过，`pnpm type-check`、Prisma validate/diff、`pnpm build`、双语 532 及缺键注入通过，`pnpm exec eslint src --no-fix` 0 错误、275 警告。Chrome shipping 通过；history 首次登录刷新打断跳转，修正测试等待主文档导航，`node --check` 和双语 Chrome 连续两次通过。
