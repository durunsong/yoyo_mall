# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#143 C1 接入可控的机器翻译与 AI 精翻](https://github.com/durunsong/yoyo_mall/issues/143) · `YO-L10N-V1-C1` · `main`

## Why

`draftingEnabled()` 仅允许隔离测试库和本地替身，不能把已有按钮当作已接通真实服务。

## What Changes

在 `/admin/translations` 增设服务与策略设置。提供真实可配置的机器翻译、AI 精翻适配及禁用/手动模式；按模块和语言选一种处理路径，支持经济、均衡和精翻策略，不强制双重调用。只传脱敏获准文本及必需语境，限制大小、超时和返回字段；恢复保护片段后产出候选与用量，不直接发布。

**边界与兼容：** 仅服务端使用受管凭据，设置只显示非秘密信息。未授权不得启用付费服务或外传真实数据；不把商品库、订单、顾客数据、收件人或后台秘密发给模型。保留离线测试和手工编辑。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `translation-drafting`: 按授权和配置为脱敏字段选择机器翻译或 AI 精翻，只返回经结构校验的候选与用量；允许完全关闭外发。

## Impact

`src/lib/server/translation-drafts.ts`、`src/lib/i18n/draft-protection.ts`、管理端翻译设置、服务端适配器与审计。

直接前置：[#142 B3](https://github.com/durunsong/yoyo_mall/issues/142) `reuse-reviewed-translations`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#78](https://github.com/durunsong/yoyo_mall/issues/78)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)。
