# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#138 A2 按需装载可校验的商城语言包](https://github.com/durunsong/yoyo_mall/issues/138) · `YO-L10N-V1-A2` · `main`

## Why

现有 `public/locales`、`src/locales` 只有中英，服务端按文件读词典并缓存；单加后台目录无法让新界面文案生效。

## What Changes

复用中英键集和预制语言包；提供后台导入、校验、预览、版本发布与回退，运行时按语言和命名空间取已发布版本，服务端及客户端共用。支持日语首包和同一构建导入法语，包缺项可导出补齐。提供覆盖率、占位符和关键键检查。

**边界与兼容：** 只含顾客端固定文案，管理端无需同步增加所有语种。非关键缺词按回退策略，不能显示内部键；不使用任意文件路径、可执行模板或顾客实时翻译。

## Capabilities

### New Capabilities

- `runtime-language-packs`: 允许运营在运行中的商城校验、预览、发布和恢复按语言分组的界面词典；公开会话只装载当前所需的有效版本。

### Modified Capabilities

无。

## Impact

`src/lib/server/translations.ts`、`src/lib/i18n/dictionary.ts`、`src/app/locales/[locale]/[namespace]/route.ts`、`use-i18n`、`scripts/check-storefront-i18n.cjs`、语言管理。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#6](https://github.com/durunsong/yoyo_mall/issues/6)、[#57](https://github.com/durunsong/yoyo_mall/issues/57)、[#63](https://github.com/durunsong/yoyo_mall/issues/63)、[#79](https://github.com/durunsong/yoyo_mall/issues/79)。
