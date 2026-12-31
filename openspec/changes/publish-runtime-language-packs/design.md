# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#138 A2 按需装载可校验的商城语言包](https://github.com/durunsong/yoyo_mall/issues/138) · `YO-L10N-V1-A2` · `main`

## Context

现有 `public/locales`、`src/locales` 只有中英，服务端按文件读词典并缓存；单加后台目录无法让新界面文案生效。

改动入口与消费方：`src/lib/server/translations.ts`、`src/lib/i18n/dictionary.ts`、`src/app/locales/[locale]/[namespace]/route.ts`、`use-i18n`、`scripts/check-storefront-i18n.cjs`、语言管理。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 允许运营在运行中的商城校验、预览、发布和恢复按语言分组的界面词典；公开会话只装载当前所需的有效版本。契约：[runtime-language-packs](specs/runtime-language-packs/spec.md)。

**非目标与兼容：** 只含顾客端固定文案，管理端无需同步增加所有语种。非关键缺词按回退策略，不能显示内部键；不使用任意文件路径、可执行模板或顾客实时翻译。

## Decisions

校验导入数据后保存不可变版本，切换发布指针而非覆盖静态文件。公开读取按语言、命名空间和版本缓存；预览单独鉴权且不共享缓存。首屏把所用版本交给客户端，避免混用新旧包。

复用中英键集和预制语言包；提供后台导入、校验、预览、版本发布与回退，运行时按语言和命名空间取已发布版本，服务端及客户端共用。支持日语首包和同一构建导入法语，包缺项可导出补齐。提供覆盖率、占位符和关键键检查。

## Risks / Trade-offs

占位符或关键键丢失 → 依据基准键集逐项报告并禁止切版；普通缺项返回回退来源，不能把内部键当文案。

## Migration Plan

先将内置中英包作为兼容读源，再接 A1 就绪查询和导入包；回滚时切回已验证版本并使相应缓存失效。

## Verification

- **真实入口：** `/admin/settings` → 国际化管理（扩展语言包入口）→ 预览；`/locales/{locale}/{namespace}`、首页、登录、购物车和结算。
- **前置数据：** 既有中英包、日语完整包、法语缺失结算键或更改变量的包；两会话分别预览和公开浏览。
- **操作：** 导入错误包后查看定位，修正再导入、发布、切换、刷新，替换同语种包后恢复上版。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only locale cart settings`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 缺关键文案、变量不匹配、畸形包及越权均不能上线；草稿不污染公开缓存，缺失普通词明确回退。
- **AC2** 同一应用构建添加语言并发布，无需改仓库或重启；服务端首屏与客户端一致，不一次下载全部语言，不调用外部翻译。
- **AC3** 验证缓存按版本隔离和失效，旧中英文站点不依赖新包即可访问；静态检查能检出新引入的业务双语分支及漏键，保留兼容代码例外清单。
