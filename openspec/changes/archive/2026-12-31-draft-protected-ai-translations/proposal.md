# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#80 批量生成受保护的 AI 翻译草稿](https://github.com/durunsong/yoyo_mall/issues/80) · `main` · D2（四期 · AI 翻译与审核） · `YO-MARKETS-V1-D2`

## Why

人工逐条翻译成本高；无统一可恢复的翻译任务和品牌词保护。

## What Changes

- 支持当前商品一键生成、按缺译/过期批量生成，提交前显示语言与字段数量。仅向获准服务发允许字段，保护品牌、型号、SKU、占位符、富文本及专名词表；以资源、源版本、目标语和任务去重，按项重试。
- 范围边界：只产草稿，不覆盖人工发布值；不在顾客请求中调用模型，不绑定未经确认的付费服务或外发客户数据。

## Capabilities

### New Capabilities

- `translation-drafting`：受保护的批量翻译草稿，见[行为与场景](specs/translation-drafting/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：翻译中心、/admin/products、分类与运营编辑器；新增 TranslationTask、翻译适配与任务执行入口。
- 直接前置：[D1 #79 track-translation-coverage](../2026-12-31-track-translation-coverage/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
