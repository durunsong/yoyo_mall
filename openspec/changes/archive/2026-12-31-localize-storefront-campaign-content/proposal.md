# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#61 翻译首页与商详运营配置](https://github.com/durunsong/yoyo_mall/issues/61) · `main` · A5（一期 · 动态内容双语化） · `YO-MARKETS-V1-A5`

## Why

首页商品区标题为单字段，前台还特判「精选商品」；商详分享、推荐、评价标题及公告是运营文案。

## What Changes

- 模块用稳定标识和 translations 保存标题、副标题、按钮、公告、品牌介绍、分享及评价推荐文案；支持各语种 Banner 图片和 alt，后台按语言预览，保存后更新相关页面。
- 范围边界：沿用旧 JSON、原始图片、排序、开关及商品 ID；不以中文字符串推断模块类型；三类未渲染模块由第三期补。

## Capabilities

### New Capabilities

- `merchandising-translations`：首页与商详运营翻译，见[行为与场景](specs/merchandising-translations/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/home-config、/admin/home-config/banners、/admin/settings、HomeConfig.modules、HomeBanner、Announcement、src/lib/server/storefront-home.ts、src/components/home/home-page-client.tsx。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
