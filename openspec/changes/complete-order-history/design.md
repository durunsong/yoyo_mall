# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#19 在账户中查全订单并核对金额](https://github.com/durunsong/yoyo_mall/issues/19) · `main` / C · `YO-SHOP-29a464d-17`

**入口、数据与操作**：准备同一顾客 23 单、多种状态与币种，另一个顾客一单。进入 /account/orders 切标签、翻页、搜末页订单号及商品、进详情返回，模拟查询超时。

**代码边界**：src/app/account/orders/{page.tsx,[id]/page.tsx}、src/app/api/orders/route.ts、src/app/api/orders/[id]/route.ts。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让顾客在订单超过一页后仍能按状态、订单号和商品查到自己的历史订单，并从列表到详情核对原币金额。

**Non-Goals:** 变更订单财务状态、重算历史金额或更换已有操作入口。

## Decisions

1. **跨页查找**：沿用 GET 分页和 statusGroups，先按用户约束，订单号与订单行商品快照在分页前搜索；总数和分组不套当前标签，界面标明搜索范围，排序追加 ID 作为稳定次序。

2. **原币详情**：列表和详情都传 Order.currency 和原金额给 #3 格式化逻辑，#6 仅控制语言，不从默认币种反推订单价格。

3. **导航和恢复**：将查询和页码保存在导航状态中，忽略已过时的响应；空态与错误分开，保留已有关联操作目标。

## Risks / Trade-offs

跨页请求竞态可能串数据 → 缓存按用户和查询条件区分，保留旧分页参数与细节链接；异常时保持筛选和重试，不回退为展示其他账户缓存。

## Verification

运行账户列表、详情和 GET /api/orders 测试，23 单加他人一单验证所有页的 ID 集合、状态总数及中英文手机和桌面返回行为。

验收依据（[#19](https://github.com/durunsong/yoyo_mall/issues/19)）：

- **AC1** 无搜索时全部始终为 23；末页、跨页搜索无遗漏或重复，不展示其他顾客记录。
- **AC2** 同一订单在列表与详情币种和数值一致，切换店铺默认币种不改变旧单；空结果可重置。
- **AC3** 快速切换标签时旧响应不覆盖新条件，失败可保留筛选重试，返回恢复原位置。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
