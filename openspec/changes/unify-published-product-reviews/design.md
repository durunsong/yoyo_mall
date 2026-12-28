# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#15 开放首评并统一公开评价统计](https://github.com/durunsong/yoyo_mall/issues/15) · `main` / B · `YO-SHOP-29a464d-13`

**入口、数据与操作**：准备无评价商品、已送达含两商品的订单、25 条公开与 2 条非公开的不同评分。由 /account/orders 选择一行写首评，再从商品卡、详情与评价列表核对。

**代码边界**：src/components/products/{product-detail-client,product-reviews,product-card}.tsx、src/lib/server/products.ts、src/app/api/products/[id]/reviews、src/app/account/orders。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让无评价商品也能收到第一条评价，顾客在商品卡、详情和评价列表看到同一套公开评分与购买标记。

**Non-Goals:** 改变现有登录和已购资格、积分返现或扩建审核系统。

## Decisions

1. **首评入口**：空态仍挂载可用表单，订单操作按行链接到商品评价区；界面与提交端沿用评价开关和登录检查。

2. **重复与已购**：沿用 Review 的商品与用户唯一约束，复用服务端 DELIVERED 订单行核对，重复冲突时取已有结果而非前端累加。

3. **全量公开聚合**：共享 isPublished 条件计算总数、均分和分星计数，正文单独筛选与分页，不用截取的评论样本计算均分。

## Risks / Trade-offs

聚合与正文缓存时间不同会造成首评丢失 → 提交成功后刷新统计和正文，旧记录按原公开标志读取；异常时保留输入，禁止放宽发布条件。

## Verification

对评价路由、商品查询和订单行链接运行 Jest，分别使用零评价商品和 25 条公开加 2 条非公开样例，验证中英文键盘提交与失败重试。

验收依据（[#15](https://github.com/durunsong/yoyo_mall/issues/15)）：

- **AC1** 首条可提交，刷新可见；重复提交不重复计数，网络失败保留输入，已购标识符合实际记录。
- **AC2** 样例各处仅统计 25 条公开评价且均分一致，翻页或按星筛选不改变全局聚合。
- **AC3** 禁用评价不暴露提交入口；旧评价正常展示，未公开正文不进入前台。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
