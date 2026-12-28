# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#6 统一双语路由与购物文案](https://github.com/durunsong/yoyo_mall/issues/6) · `main` / A · `YO-SHOP-29a464d-04`

## Why

服务端默认语言、路径与浏览器偏好不一致；缺词直接返回键名，列表和详情等页面备用文本无法生效。

## What Changes

- 语言路径优先，用户选择供无语言路径复用，最后用店铺默认；服务端与客户端采用同一结果。补现有两套词典、明确缺词回退，保留旧入口及查询参数。语言不改国家、货币或订单。
- 让两种语言的购物路径从服务端首屏到客户端切换都使用一致的页面语言、导航名称和商品上下文。
- 不包含：新增语言、切换国家或币种、改动订单数据。

## Capabilities

### New Capabilities

- `storefront-localization`: 统一双语路由与购物文案，详见[行为与场景](specs/storefront-localization/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/[locale]、src/app/products、src/app/layout.tsx、src/hooks/use-i18n.ts、src/lib/i18n/dictionary.ts、public/locales、语言切换组件。
- 直接前置：无，可独立开始。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
