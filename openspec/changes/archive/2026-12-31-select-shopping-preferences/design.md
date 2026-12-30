# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#67 切换地区语言与交易币种](https://github.com/durunsong/yoyo_mall/issues/67) · `main` · B4（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B4`

## Context

前台菜单只有中英文，已有语言 cookie 及查询参数保留；缺少统一地区偏好。见[提案](proposal.md)及[行为契约](specs/shopping-preferences/spec.md)。

- 入口与影响面：src/components/layout/shadcn-header.tsx、src/hooks/use-i18n.ts、src/lib/server/storefront-locale.ts、/products、/account/settings。
- 直接前置：[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)、[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[merge-guest-cart-on-login](../../merge-guest-cart-on-login/proposal.md)（[#12](https://github.com/durunsong/yoyo_mall/issues/12)）、[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 地区、语言和币种独立选择。桌面与手机提供配送至、语言、交易币种和确认操作。首次按有效浏览器语言、可服务地区及店铺默认推荐；显式路径管语言、手选优先保存。只切语言不动市场；换市场匹配默认币，可再选允许币种。按用户隔离，服务端首屏与客户端共用结果。

**Non-Goals:** 选择不等于改收货地址；不得根据语言推断销售国家。不在价格与报价链就绪前开放真实多币购买。

## Decisions

1. 拆分候选与已确认偏好，路径仅管语言；显式选择优先，首次推荐不能覆盖用户已存选择。
2. 桌面与移动共用确认面板；服务端首屏同步有效偏好，按账号及请求代次丢弃旧响应，预留 B6 购物车确认接点。
3. 直接改地址或立即提交会绕过重算，因此非空车待 B6 确认，多币实购待 B7 验证。

## Risks / Trade-offs

- [直接改地址或立即提交会绕过重算] → 以「切换地区、取消，再提交已停用的偏好」验证：切市场只列允许币，取消不生效；禁用偏好或无效输入可恢复且不会静默改变已确认交易。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先用原入口和旧数据做对照，再小范围启用新读路径。回退时停用新入口并清理对应缓存，保留原有 URL、偏好和业务记录；不能绕过可见性、报价或授权校验。

## Verification

从带分类、关键词的 /products 进入有选中规格的详情并加购，以美国＋中文＋USD 刷新，改配送区，再取消第二次修改并切换账号。

### Acceptance Criteria

1. 只换语言时国家、币种、商品、已选规格、筛选和购物车均保持；刷新无闪回。
2. 切市场只列允许币，取消不生效；禁用偏好或无效输入可恢复且不会静默改变已确认交易。
3. 手机及键盘可完成，登录、登出和多标签切换不串用户；旧无偏好链接仍可用。
4. 同一市场启用两种可交易币，固定语言和配送地区，仅选备选币并确认后刷新，币种保留且地址、语言、市场不变；取消或提交未允许币种不改变已确认偏好。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
