# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#77 批量导入导出并复制商品](https://github.com/durunsong/yoyo_mall/issues/77) · `main` · C6（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C6`

## Why

现有批量动作以状态、分类和删除为主，不能完整迁移带翻译、规格和市场价的目录。

## What Changes

- 提供带版本的导入导出模板，按商品与 SKU 稳定标识校验，预览新增、更新、冲突及逐行错误；确认后按商品原子落库，重复批次可恢复。复制生成未发布草稿，要求新 SKU。
- 范围边界：兼容旧批量操作；不复制订单、评论、预留和销售记录，不通过空列静默清除存量。

## Capabilities

### New Capabilities

- `catalog-batch-transfer`：目录导入导出与复制，见[行为与场景](specs/catalog-batch-transfer/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/products、/api/products/bulk、src/components/admin/{bulk-actions,export-button}.tsx。
- 直接前置：[C5 #76 streamline-product-inventory-editing](../2026-12-31-streamline-product-inventory-editing/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
