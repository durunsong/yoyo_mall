# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#6 统一双语路由与购物文案](https://github.com/durunsong/yoyo_mall/issues/6) · `main` / A · `YO-SHOP-29a464d-04`

**入口、数据与操作**：以 /en-US 和 /zh-CN 进入，切换语言后搜索、翻页、进详情、加购与结算并刷新；使用空列表、无评价、缺一个翻译键和无效语言路径。

**代码边界**：src/app/[locale]、src/app/products、src/app/layout.tsx、src/hooks/use-i18n.ts、src/lib/i18n/dictionary.ts、public/locales、语言切换组件。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让两种语言的购物路径从服务端首屏到客户端切换都使用一致的页面语言、导航名称和商品上下文。

**Non-Goals:** 新增语言、切换国家或币种、改动订单数据。

## Decisions

1. **语言来源**：让服务端布局、标题、html lang 与 use-i18n 消费同一个解析结果；仅匹配受支持的地区码，不让动态段兜底所有路径。

2. **切换时保留上下文**：在既有导航上保留 pathname 对应目标与 search 参数，持续保存用户选择，不强制生成不存在的地区子路由。

3. **缺词与空态**：按调用点而非两份词典互比建立键清单，补齐双语词条并让备用文案生效；动态状态用界面用例逐一验证。

## Risks / Trade-offs

双套语言来源会造成首屏闪动 → 共用解析规则与允许列表，保留无前缀旧链接，回退时不清用户选择或购物车。

## Verification

扩展 root-page 与购物界面测试，覆盖英文、中文、移动端键盘及读屏名称；运行缺键校验并用故意缺键样例证明会报错。

验收依据（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）：

- **AC1** 中英文列表、详情、结算、导航及读屏名称不显示 resetFilters、noProducts、freeShippingDesc 等键名。
- **AC2** 切换保留商品、筛选与购物车；刷新后页面标题、正文、html lang 和控件语言一致；未知一级路径不被当作首页。
- **AC3** 静态检查逐个对照购物路径调用键，两个词典同时缺也能失败；动态状态键有界面回归。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
