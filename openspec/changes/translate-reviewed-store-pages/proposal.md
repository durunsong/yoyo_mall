# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#153 E3 本地化导航、帮助页面与受审政策](https://github.com/durunsong/yoyo_mall/issues/153) · `YO-L10N-V1-E3` · `main`

## Why

导航分区和链接仍有 titleEn/titleZh、nameEn/nameZh；服务内容已有独立审批，通用候选不能直接替代审批。

## What Changes

登记导航、页脚分组、帮助与自定义页面标题、正文和替代文案，按语种编辑与预览。政策仅对获准公开文案辅助生成草稿，关联业务审批及适用版本，强制人工复核；链接指向同一资源。

**边界与兼容：** 不翻译真实联络数据、URL、联系方式、富文本结构，不自动承诺新政策。沿用审核权限及已核准回退；缺必需核准版本阻断对应放行。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `service-content-localization`: 允许按语言发布导航和服务页面，但政策只有在对应版本获业务审批后才能被展示或用作回退。
- `localized-store-pages`: 让翻译后的菜单和页面保留目标资源、页面版本及启停限制。

## Impact

`/admin/footer-config`、`/api/admin/footer-sections`、`footer-links`、`store-pages`、`service-releases`、`translation-inventory.ts`、`translation-publish.ts`、服务及页脚消费方。

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#9](https://github.com/durunsong/yoyo_mall/issues/9)、[#62](https://github.com/durunsong/yoyo_mall/issues/62)、[#75](https://github.com/durunsong/yoyo_mall/issues/75)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)。
