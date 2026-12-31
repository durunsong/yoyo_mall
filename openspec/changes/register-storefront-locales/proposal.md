# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#137 A1 注册筹备语言并控制开放范围](https://github.com/durunsong/yoyo_mall/issues/137) · `YO-L10N-V1-A1` · `main`

## Why

设置允许保存 fr-FR 草稿，但 isLocale 仅接受中英，validDirectory 会拒绝第三语；任务、审核等接口各有双语枚举。

## What Changes

统一语言目录与校验入口。记录规范代码、本地显示名、来源语、回退语、排序、是否参与自动翻译；区分运营筹备、可公开、停用。按已启用及明确筹备的不同目标语生成集合，排除源语，同一语言跨市场只算一次。公开仍须语言包就绪；为 A2 提供可测试的就绪接口。

**边界与兼容：** 不因新增市场自动新增方言；保留 zh/en 旧别名、已有默认语、已发布内容及偏好，不能把全部字符串当有效语言。此项不交付语言包或改变币种。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `language-publication`: 把登记、允许生成和顾客可见作为三个独立判断；只为获选的不同目标语言准备翻译，发布时复核语言包和默认语可用性。

## Impact

`/admin/settings` 国际化管理、`src/lib/i18n/{locale,publication}.ts`、`server/storefront-locale.ts`、`/api/admin/settings`、语言选择器和各语言入参校验。

直接前置：无；从目标分支基线开始。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#6](https://github.com/durunsong/yoyo_mall/issues/6)、[#57](https://github.com/durunsong/yoyo_mall/issues/57)、[#64](https://github.com/durunsong/yoyo_mall/issues/64)、[#67](https://github.com/durunsong/yoyo_mall/issues/67)。
