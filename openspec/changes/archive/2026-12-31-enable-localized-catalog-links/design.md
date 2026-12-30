# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#84 让语言化商品与分类链接可分享](https://github.com/durunsong/yoyo_mall/issues/84) · `main` · E3（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E3`

## Context

首页有语言前缀，列表依赖偏好，商品旧链接支持 ID 和 lang；分享对象可能以另一种语言打开。见[提案](proposal.md)及[行为契约](specs/localized-catalog-routing/spec.md)。

- 入口与影响面：src/proxy.ts、src/lib/i18n/locale.ts、src/app/[locale]、/products、/products/[id]、/categories、src/lib/products/query.ts。
- 直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）、[align-product-search-indexing](../../align-product-search-indexing/proposal.md)（[#16](https://github.com/durunsong/yoyo_mall/issues/16)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 语言化路径与旧链接解析。为首页、目录、分类及商品提供 /{locale}/products、/{locale}/products/{slug}、/{locale}/categories/{slug} 等稳定入口。统一导航、分享和切语生成，旧 ID、slug、无前缀、lang 与原筛选参数可解析，保留历史别名。

**Non-Goals:** 不改支付回跳、账户、后台或 API 地址；URL 语言不重设交易市场，避免重定向环和预取污染。

## Decisions

1. 按语种、资源类型和稳定 ID 生成规范 slug 路径，保留历史别名并拒绝冲突。
2. 统一代理和导航的解析顺序，旧 ID 与 lang 保留合法筛选及规格；明确区分未知资源与临时错误。
3. 预取写偏好会改变其他标签页，因此仅显式选择可持久化，支付与账户路由保持原处理。

## Risks / Trade-offs

- [预取写偏好会改变其他标签页] → 以「访问历史 ID、旧别名、无效语言、下架商品并模拟临时读取失败」验证：旧入口到有效页面无环；别名冲突不可保存，未知或下架返回 404、暂时性读取失败 503。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先用原入口和旧数据做对照，再小范围启用新读路径。回退时停用新入口并清理对应缓存，保留原有 URL、偏好和业务记录；不能绕过可见性、报价或授权校验。

## Verification

从 /en-US 进入列表筛选及规格页，复制链接到中文偏好浏览器；访问旧 /products/[id]?lang=zh-CN、旧 slug、无效语言和下架商品。

### Acceptance Criteria

1. 分享链接首屏语言正确，指向同一资源；切语保留合法参数、规格和购物车。
2. 旧入口到有效页面无环；别名冲突不可保存，未知或下架返回 404、暂时性读取失败 503。
3. 预取不改用户偏好；账户和支付回跳旧链接回归通过。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
