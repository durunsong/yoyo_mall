# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#152 E2 在首页装修与公告中复用翻译编辑](https://github.com/durunsong/yoyo_mall/issues/152) · `YO-L10N-V1-E2` · `main`

## Why

首页模块、横幅和公告已有双语与市场发布版本；新语种候选需要绑定实际装修版本，不能发布时带出其他草稿。

## What Changes

登记模块标题、副标题、描述、按钮、Banner 文案/替代文字、公告及站点名称描述；按模块 ID、版本与语言关联，原页修改、锁定、定时预览和恢复沿用现有流程，区分市场专属素材与通用文案。

**边界与兼容：** 保留中英配置、链接、素材、排期和投放市场；不自动重绘图片或翻译图片内像素，不因翻译发布未选装修。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `merchandising-translations`: 将装修和公告译文绑定到具体内容版本与投放范围，独立发布某种语言时不带出其他布局或市场素材。

## Impact

`/admin/home-config`、`/admin/home-config/banners`、`/admin/settings` 公告、`/api/admin/campaign-copy`、`src/lib/i18n/campaign.ts`、装修预览/发布及首页、商详。

直接前置：[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#61](https://github.com/durunsong/yoyo_mall/issues/61)、[#73](https://github.com/durunsong/yoyo_mall/issues/73)、[#74](https://github.com/durunsong/yoyo_mall/issues/74)、[#75](https://github.com/durunsong/yoyo_mall/issues/75)。
