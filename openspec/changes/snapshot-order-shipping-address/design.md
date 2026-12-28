# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#4 保存收货信息并冻结订单地址](https://github.com/durunsong/yoyo_mall/issues/4) · `main` / A · `YO-SHOP-29a464d-02`

**入口、数据与操作**：登录顾客有默认地址 A，另填地址 B。/cart → /checkout 修改电话和房号 → 支付初始化失败 → 修改后重试 → /account/orders/[id] 和 /admin/orders/[id] 核对。

**代码边界**：src/app/(shop)/checkout/page.tsx、src/app/api/user/addresses、src/app/api/orders、prisma/schema.prisma、前后台订单详情。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让顾客确认的地址、电话和通知邮箱在下单后保持稳定，顾客查单和运营拣货读取同一份必要信息。

**Non-Goals:** 订单改派、推测历史快照、默认改写地址簿。

## Decisions

1. **确认地址与默认选择**：复用地址簿查询和目的地列表，编辑即失效旧 ID 绑定；以完整表单确认而不是只比较街道，独立处理设默认意图。

2. **配送校验**：前端按市场显示必填项，服务端在建单事务重新校验地址归属、有效性与配送范围；禁止无依据默认 US。

3. **订单地址固定**：在 Order 上增加可空快照与订单同事务写入；前后台详情优先读快照，待付重试只读，重选走新确认而非覆盖原单。

## Risks / Trade-offs

复制个人信息会扩大暴露面 → 只保存履约所需字段，按订单权限读取、日志脱敏。先加可空快照并部署兼容读，再启用写入；回退保留快照读取，缺失且无原地址时展示不可用。

## Verification

在隔离库运行地址与建单接口、结算表单和前后台详情回归，比对地址簿默认项与订单快照，并检查旧单和跨账户读取。

验收依据（[#4](https://github.com/durunsong/yoyo_mall/issues/4)）：

- **AC1** 订单使用最后确认的信息，默认 A 不变；编辑或删除地址簿条目不改变已建订单展示和拣货信息。
- **AC2** 缺少当地必填字段、不可配送国家或地址已失效时保留其他输入，定位错误，不建错单。
- **AC3** 已有待付单不可静默替换地址；向用户区分继续原单与重新确认。旧单无快照仍可查，不批量重写。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
