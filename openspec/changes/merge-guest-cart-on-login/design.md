# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#12 支持游客加购与登录合并](https://github.com/durunsong/yoyo_mall/issues/12) · `main` / B · `YO-SHOP-29a464d-10`

**入口、数据与操作**：无登录会话从首页、列表、详情加同款 A 与其他规格 B，刷新并改量；已有账户车中含 A。点结算取消登录，再登录，重复触发同步并模拟断网。

**代码边界**：src/components/{home,products,cart}、src/lib/cart/client.ts、src/store/cart-store.ts、src/app/api/cart/sync、登录弹窗。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让未登录访客先选商品再登录，草稿与账户购物车只合并一次，并在身份切换时隔离不同顾客的内容。

**Non-Goals:** 游客支付、匿名查单、将本地展示金额当成成交价。

## Decisions

1. **游客草稿**：在共享加购和 CartSync 区分游客与账户状态，仅持久化商品、规格、数量及必要同步标识，不在未认证时清空草稿。

2. **登录合并**：扩展现有同步接口，兼容原入口；同事务记录合并批次并复用 #5 原子写入，重试读取已提交结果而非重复加量。

3. **变更提示与隔离**：以服务端重新定价和库存检查生成确认列表，缺旧价依据也要求核对；按会话隔离未决合并和迟到响应，退出清除账户视图。

## Risks / Trade-offs

同步已提交但响应丢失会重复累计 → 保留按账户与草稿批次唯一的合并凭据，服务恢复后查原结果；暂停合并时保留隔离草稿，不覆盖账户车。

## Verification

扩展 cart/client、cart-store 和 /api/cart/sync 路由回归，测试首页、列表、详情、登录取消、断网重发、两账户切换及未认证建单拒绝。

验收依据（[#12](https://github.com/durunsong/yoyo_mall/issues/12)）：

- **AC1** 加购不强制登录，刷新与取消登录后内容保留；登录后相同规格正确累加一次，不同规格独立。
- **AC2** 失效、改价和超量商品需明确确认；同步失败可重试，重放不重复累计。
- **AC3** 已登录用户直接加购不退化；退出并换账户不显示上一账户数据，游客不能直接建单。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
