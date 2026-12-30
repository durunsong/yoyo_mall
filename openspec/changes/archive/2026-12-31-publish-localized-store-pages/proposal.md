# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#75 管理店铺导航自定义页面与本地化素材](https://github.com/durunsong/yoyo_mall/issues/75) · `main` · C4（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C4`

## Why

页脚、站点和图片配置分散，顶部导航及帮助页面缺少一致的可运营目标和素材引用管理。

## What Changes

- 为导航、页脚、自定义页和媒体库提供按语言与市场编辑、预览、发布和引用检查；管理图片版本、替代文本、导航排序与目标 ID，政策沿用审核记录。
- 范围边界：复用已有媒体上传及权限，不更换供应商，不改路由保留字；旧外链和旧图片可读，不删除在用资源。

## Capabilities

### New Capabilities

- `localized-store-pages`：本地化页面、导航和素材引用，见[行为与场景](specs/localized-store-pages/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/footer-config、/admin/settings、src/components/admin/image-upload.tsx、src/components/layout、/help、/faq、/contact。
- 直接前置：[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)、[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
