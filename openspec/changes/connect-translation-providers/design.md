# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#143 C1 接入可控的机器翻译与 AI 精翻](https://github.com/durunsong/yoyo_mall/issues/143) · `YO-L10N-V1-C1` · `main`

## Context

`draftingEnabled()` 仅允许隔离测试库和本地替身，不能把已有按钮当作已接通真实服务。

改动入口与消费方：`src/lib/server/translation-drafts.ts`、`src/lib/i18n/draft-protection.ts`、管理端翻译设置、服务端适配器与审计。

直接前置：[#142 B3](https://github.com/durunsong/yoyo_mall/issues/142) `reuse-reviewed-translations`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 按授权和配置为脱敏字段选择机器翻译或 AI 精翻，只返回经结构校验的候选与用量；允许完全关闭外发。契约：[translation-drafting](specs/translation-drafting/spec.md)。

**非目标与兼容：** 仅服务端使用受管凭据，设置只显示非秘密信息。未授权不得启用付费服务或外传真实数据；不把商品库、订单、顾客数据、收件人或后台秘密发给模型。保留离线测试和手工编辑。

## Decisions

保留离线替身，与快速翻译和精翻共用含字段标识、语种对、受保护文本及必要语境的契约。每项仅选一种策略，不默认串联两次调用；结果按标识核对而非按数组顺序猜测。

在 `/admin/translations` 增设服务与策略设置。提供真实可配置的机器翻译、AI 精翻适配及禁用/手动模式；按模块和语言选一种处理路径，支持经济、均衡和精翻策略，不强制双重调用。只传脱敏获准文本及必需语境，限制大小、超时和返回字段；恢复保护片段后产出候选与用量，不直接发布。

## Risks / Trade-offs

数据外泄或错误重试 → 出站前做字段白名单、长度和权限检查；超时区分未发送和受理未知，限流允许退避，错语、缺行、重复标识与格式破坏不得写回。

## Migration Plan

默认禁用外部路径，隔离样本先验证契约；经单独授权才连接真实测试服务。异常立即关闭外发，保留人工流程、已有候选及待核实费用。

## Verification

- **真实入口：** `/admin/translations` → 翻译设置（新增）→ 用合成商品小样试译；`/api/admin/translations/tasks` 的服务端执行路径。
- **前置数据：** 带品牌、SKU、数值、变量及 HTML 的合成字段；手工、快速和精翻策略，可控替身和经单独授权的供应商测试环境。
- **操作：** 分别关闭、启用快速翻译和营销精翻，记录出站请求与结果；模拟超时、429、错语言、缺行、乱序、损坏格式和未授权设置。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 手动/禁用及记忆命中不外呼；普通文案和营销文案按配置路由且只产草稿，不能把结果错配到另一行。
- **AC2** 可重试与不可重试错误分开记录；变量、数字、型号或结构损坏被拦截，日志与返回值无秘密和个人数据。
- **AC3** 留存接口契约测试和经授权的真实测试环境最小样本结果；无授权时明确标记外部联调未验，不能用本地替身冒充真实通过。
