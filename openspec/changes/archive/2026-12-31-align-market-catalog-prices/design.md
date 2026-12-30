# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#68 统一市场商品展示与价格筛选](https://github.com/durunsong/yoyo_mall/issues/68) · `main` · B5（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B5`

## Context

首页、列表及详情直接消费商品原价；列表按数据库基础价筛选，格式化固定英文。见[提案](proposal.md)及[行为契约](specs/market-catalog-pricing/spec.md)。

- 入口与影响面：/、/products、/categories、/deals、/account/wishlist、/products/[id]、/api/products/[id]/realtime、src/components/products/product-card.tsx、src/lib/server/products.ts。
- 直接前置：[B3 #66 price-market-sellable-units](../2026-12-31-price-market-sellable-units/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)。
- 已合入的复用基线：[unify-payment-currency](../../unify-payment-currency/proposal.md)（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）、[publish-configured-storefront-home](../../publish-configured-storefront-home/proposal.md)（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）、[enable-variant-purchasing](../../enable-variant-purchasing/proposal.md)（[#13](https://github.com/durunsong/yoyo_mall/issues/13)）、[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 前台价格、筛选与分页一致性。统一读取当前市场有效价与可售性，覆盖推荐、折扣、心愿单、详情和实时规格；按当前语言格式化并明确币种。按展示价过滤、排序后再分页，价格区间说明币种，缓存区分市场、语言、币种与版本。

**Non-Goals:** 不在浏览器自行换算。保留旧查询入口；切币时明确处理原筛选金额并提示，不把同一数字默认为另一币。

## Decisions

1. 将 B3 可售单元投影接入商品卡、详情、推荐、心愿单与实时接口，统一格式化和币种标识。
2. 服务端按有效展示价过滤排序后计数分页；切币时提示并清除不再同币的金额条件，保留其他有效参数。
3. 仅在当前页换算会漏项，因此缓存包含市场、语言、币种和价格版本，迟到响应按选择代次丢弃。

## Risks / Trade-offs

- [仅在当前页换算会漏项] → 以「切换市场时插入无价和禁售项，延迟原市场响应」验证：禁售不进入在售推荐，无价不可加购；过期缓存或慢响应不串市场。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先用原入口和旧数据做对照，再小范围启用新读路径。回退时停用新入口并清理对应缓存，保留原有 URL、偏好和业务记录；不能绕过可见性、报价或授权校验。

## Verification

准备基础价格顺序与市场价顺序相反的两款商品、无价和禁售 SKU；跨两个市场访问列表，筛选价格、排序、翻页、进详情并换规格。

### Acceptance Criteria

1. 同一单元在各入口的售价、划线价、币种一致；上下限、总数及分页按有效价。
2. 禁售不进入在售推荐，无价不可加购；过期缓存或慢响应不串市场。
3. 同币不同语言数值相同，JPY/CNY 可辨，旧链接与无配置原币用户可用。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
