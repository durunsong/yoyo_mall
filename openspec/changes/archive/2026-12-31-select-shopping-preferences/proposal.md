# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#67 切换地区语言与交易币种](https://github.com/durunsong/yoyo_mall/issues/67) · `main` · B4（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B4`

## Why

前台菜单只有中英文，已有语言 cookie 及查询参数保留；缺少统一地区偏好。

## What Changes

- 桌面与手机提供配送至、语言、交易币种和确认操作。首次按有效浏览器语言、可服务地区及店铺默认推荐；显式路径管语言、手选优先保存。只切语言不动市场；换市场匹配默认币，可再选允许币种。按用户隔离，服务端首屏与客户端共用结果。
- 范围边界：选择不等于改收货地址；不得根据语言推断销售国家。不在价格与报价链就绪前开放真实多币购买。

## Capabilities

### New Capabilities

- `shopping-preferences`：地区、语言和币种独立选择，见[行为与场景](specs/shopping-preferences/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：src/components/layout/shadcn-header.tsx、src/hooks/use-i18n.ts、src/lib/server/storefront-locale.ts、/products、/account/settings。
- 直接前置：[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)、[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
