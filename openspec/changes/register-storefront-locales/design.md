# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#137 A1 注册筹备语言并控制开放范围](https://github.com/durunsong/yoyo_mall/issues/137) · `YO-L10N-V1-A1` · `main`

## Context

设置允许保存 fr-FR 草稿，但 isLocale 仅接受中英，validDirectory 会拒绝第三语；任务、审核等接口各有双语枚举。

改动入口与消费方：`/admin/settings` 国际化管理、`src/lib/i18n/{locale,publication}.ts`、`server/storefront-locale.ts`、`/api/admin/settings`、语言选择器和各语言入参校验。

直接前置：无；从目标分支基线开始。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 把登记、允许生成和顾客可见作为三个独立判断；只为获选的不同目标语言准备翻译，发布时复核语言包和默认语可用性。契约：[language-publication](specs/language-publication/spec.md)。

**非目标与兼容：** 不因新增市场自动新增方言；保留 zh/en 旧别名、已有默认语、已发布内容及偏好，不能把全部字符串当有效语言。此项不交付语言包或改变币种。

## Decisions

用同一规范代码查目录，分别投影管理、翻译、公开三个集合。语法合法不等于已登记；比起扩充双语枚举，此法让新增语言不要求逐处发布代码。A2 接管就绪检查前，新语种默认未就绪，仅测试可注入通过。

统一语言目录与校验入口。记录规范代码、本地显示名、来源语、回退语、排序、是否参与自动翻译；区分运营筹备、可公开、停用。按已启用及明确筹备的不同目标语生成集合，排除源语，同一语言跨市场只算一次。公开仍须语言包就绪；为 A2 提供可测试的就绪接口。

## Risks / Trade-offs

默认语失效或回退循环 → 写前检查整张回退关系与唯一有效默认，拒绝整次非法更新。

## Migration Plan

旧目录按原可见性补缺省属性，先比对旧选择器；异常时撤回新公开项并恢复上次有效目录，不清除候选、偏好或历史。

## Verification

- **真实入口：** `/admin/settings` → 国际化管理 → 新增语言；`/api/admin/settings`；商城语言选择器。
- **前置数据：** 中英文已发布、英文默认，两个市场复用英语；另有具备设置权限和无权限用户。
- **操作：** 选择日语、指定回退英语并存为筹备，勾选翻译；再添加法语但不勾选。模拟语言包就绪后发布、排序、停用，并查看匿名选择器。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only settings locale`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 保存后重开设置仍见完整目录；日语可进任务但发布前不在前台，法语未被自动选入；中英别名可读，重复代码、回退环、未知代码被拒绝。
- **AC2** 缺包、禁用唯一默认、越权更新均不改变已有设置；可用后仅已发布语言对顾客可见，停用后偏好安全回退，历史译文保留。
- **AC3** 覆盖旧目录缺字段和新语言的单测及接口回归；新业务不得复制中英二选一校验，子模块接入由各消费项验证。
