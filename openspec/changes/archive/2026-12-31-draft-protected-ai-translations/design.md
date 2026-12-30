# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#80 批量生成受保护的 AI 翻译草稿](https://github.com/durunsong/yoyo_mall/issues/80) · `main` · D2（四期 · AI 翻译与审核） · `YO-MARKETS-V1-D2`

## Context

人工逐条翻译成本高；无统一可恢复的翻译任务和品牌词保护。见[提案](proposal.md)及[行为契约](specs/translation-drafting/spec.md)。

- 入口与影响面：翻译中心、/admin/products、分类与运营编辑器；新增 TranslationTask、翻译适配与任务执行入口。
- 直接前置：[D1 #79 track-translation-coverage](../2026-12-31-track-translation-coverage/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 受保护的批量翻译草稿。支持当前商品一键生成、按缺译/过期批量生成，提交前显示语言与字段数量。仅向获准服务发允许字段，保护品牌、型号、SKU、占位符、富文本及专名词表；以资源、源版本、目标语和任务去重，按项重试。

**Non-Goals:** 只产草稿，不覆盖人工发布值；不在顾客请求中调用模型，不绑定未经确认的付费服务或外发客户数据。

## Decisions

1. 以资源、字段、源版本、目标语和任务建立可恢复明细；仅允许字段进入适配器，先保护术语、占位符与格式。
2. 写稿前逐项校验返回结构、保护片段、源版本和人工修改状态，失败分类重试，不自动发布。
3. 整批重试可能覆盖人工稿，因此仅重试失败明细，未授权模型保持关闭，以替身捕获脱敏输入。

## Risks / Trade-offs

- [整批重试可能覆盖人工稿] → 以「返回缺变量、改型号或破坏格式的结果，并在执行中修改原文」验证：变量丢失、术语更改或源版本过时不能发布，保留错误原因和可恢复入口。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

选带 IKEA、BILLY、SKU、变量和格式的商品及分类，启动两语批次，模拟限流、无效响应、重放、编辑原文及中途恢复。

### Acceptance Criteria

1. 单条和批量均可看到成功/失败数量；重试只补失败，不重写成功及人工稿。
2. 变量丢失、术语更改或源版本过时不能发布，保留错误原因和可恢复入口。
3. 服务未配置时明确禁用 AI 但人工可用；用可控替身验证输入白名单和前台零调用。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
