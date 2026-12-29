# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#22 恢复支付回跳和补付并保护新购物车](https://github.com/durunsong/yoyo_mall/issues/22) · `main` / E · `YO-SHOP-29a464d-20`

**入口、数据与操作**：从 /cart 下单 A 后离开，另加 B，再由 /account/orders 的继续付款进入 /checkout?orderId=…；分别模拟直接付款、需跳转、回调晚到、失败后刷新及登录过期。

**代码边界**：src/app/(shop)/checkout/page.tsx、/checkout/success 返回页、src/app/account/orders、src/components/layout/conditional-layout.tsx、src/app/api/cart、支付确认接口。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让顾客离开支付页、完成渠道跳转或继续旧单后仍能恢复真实付款结果，不丢失后来加入的商品。

**Non-Goals:** 更改支付状态机、将客户端成功标志当作收款证据或重建待付单。

## Decisions

1. **真实回跳**：提供实际返回路由并携带可恢复的订单引用，复用 #19 归属查询和 #20 实际状态；优先判断结果模式，再运行普通空车逻辑，禁止信任返回参数宣称的成功。

2. **旧单补付**：把补付与新购分为两种上下文，补付只读订单行、地址与原币金额，移除清空再回填车的路径，补付不触发整车清理。

3. **普通订单清理**：以 #5 确认行 ID 和购买数量记录来源，核实支付后同事务条件扣除并写订单清理标记，删除重加的新行不匹配；重试只执行未完成清理。

4. **恢复与可操作性**：在结算布局减少重复悬浮入口，恢复只保留非支付敏感输入，重新认证后重新校验归属，不把通信失败当作拒付。

## Risks / Trade-offs

订单成功但清理中断 → 以订单为键单独重试清理，无可靠行来源时保留新车并提示核对。回退可停清理并保持查单及旧补付链接，不重放收款。

## Verification

模拟 SDK 直接返回、外部回跳、通知早晚和登录过期，运行结算、结果页及购物车路由测试；中英文手机软键盘和桌面键盘检查遮挡与焦点。

验收依据（[#22](https://github.com/durunsong/yoyo_mall/issues/22)）：

- **AC1** /checkout/success 可达且刷新可恢复；仅确认收款后显示订单号、查单入口，不因空车跳走。处理中不显示成功，不提示重复付款。
- **AC2** 补付、取消和重放都保留 B；普通支付期间另页增加相同 SKU 只减已购数量，清车失败不重建订单。
- **AC3** 缺少订单上下文、会话失效、网络超时均可安全恢复；手机键盘操作不被悬浮栏遮挡。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

## 结账公钥兼容（任务 5.1）

新购和账户补付走同一 `loadStripe` 入口。保留显式 `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`、`NEXT_PUBLIC_STRIPE_PUBLIC_KEY` 的现有优先级。两者均缺失时，构建仅把格式符合要求的 `STRIPE_PUBLIC_KEY` 映射到前者。测试公钥可用于隔离构建；正式公钥的兼容路径仅允许 `VERCEL_ENV=production`，不因 `next build` 默认生产模式而在预览启用。密钥、签名配置和格式错误的值不得经此路径写入客户端。切换公钥须重新构建。此兼容处理不代表账户、模式与通知入口已核实；实际渠道验收归 #27 5.1。
