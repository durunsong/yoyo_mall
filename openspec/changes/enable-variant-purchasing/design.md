# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#13 打通规格选购与移动端购买操作](https://github.com/durunsong/yoyo_mall/issues/13) · `main` / B · `YO-SHOP-29a464d-11`

**入口、数据与操作**：发布同商品两个不同价格与库存的规格，另有一款无规格商品。390px 触屏或桌面键盘从首页/列表进 /products/[id]，切换规格后加购并核对 /cart 与订单行。

**代码边界**：src/lib/server/products.ts、src/components/products/{product-card,product-detail-client}.tsx、src/lib/cart/client.ts、/api/cart、/api/orders、ProductVariant。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让顾客从触屏或键盘选择实际可售规格，并使所选图片、价格、库存和拣货 SKU 一直对应到订单行。

**Non-Goals:** 杜撰商品属性、改写库存记账或替代订单行预留。

## Decisions

1. **购物入口**：拆开卡片链接和购买按钮事件，移动端常显操作；原购买区滚出后再显示购买栏，复用同一选项状态与提交锁。

2. **规格贯穿**：扩展 getProductDetail 返回有效 ProductVariant、属性与库存；贯通共享 client、购物车和建单的 variantId，按 #3 计价、#7 预留并写 productSnapshot。

3. **失效与展示恢复**：按页面可见性控制库存刷新，提交时服务端复核归属和可售性；主图使用适配尺寸，展示已有材质、尺寸与适用信息而不推测。

## Risks / Trade-offs

现有 ProductImage 未直接绑定规格 → 仅用可核实映射，必要时补可选关联；老数据回退商品图或替代说明。规格不可验证时阻止购买，不代选其他 SKU。

## Verification

扩展商品查询、cart/client、加购和建单路由用例，390px 触控与桌面键盘实测中英文购买栏、缩略图、后台标签页及快照。

验收依据（[#13](https://github.com/durunsong/yoyo_mall/issues/13)）：

- **AC1** 点图打开详情，点购买只执行一次；无规格可快加，未选必选项不得代选下单，缺货项不可买。
- **AC2** 两规格在车内独立成行且价格、主图、库存、快照与拣货 SKU 对应；选择后被下架或缺货时可重新选择。
- **AC3** 主图缺失有替代，缩略图和按钮可键盘操作；主图按显示尺寸加载，隐藏标签页暂停轮询，恢复后刷新库存。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
