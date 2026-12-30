# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#77 批量导入导出并复制商品](https://github.com/durunsong/yoyo_mall/issues/77) · `main` · C6（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C6`

## Context

现有批量动作以状态、分类和删除为主，不能完整迁移带翻译、规格和市场价的目录。见[提案](proposal.md)及[行为契约](specs/catalog-batch-transfer/spec.md)。

- 入口与影响面：/admin/products、/api/products/bulk、src/components/admin/{bulk-actions,export-button}.tsx。
- 直接前置：[C5 #76 streamline-product-inventory-editing](../2026-12-31-streamline-product-inventory-editing/proposal.md)。
- 已合入的复用基线：[track-order-line-reservations](../../track-order-line-reservations/proposal.md)（[#7](https://github.com/durunsong/yoyo_mall/issues/7)）、[enable-variant-purchasing](../../enable-variant-purchasing/proposal.md)（[#13](https://github.com/durunsong/yoyo_mall/issues/13)）、[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 目录导入导出与复制。提供带版本的导入导出模板，按商品与 SKU 稳定标识校验，预览新增、更新、冲突及逐行错误；确认后按商品原子落库，重复批次可恢复。复制生成未发布草稿，要求新 SKU。

**Non-Goals:** 兼容旧批量操作；不复制订单、评论、预留和销售记录，不通过空列静默清除存量。

## Decisions

1. 定义带版本的模板，区分空列与显式修改，预检商品、SKU、译文、图片和市场价关联并定位行列。
2. 按批次与商品键记录处理结果，单品事务内复检版本；复制只生成需要新 SKU 的未发布草稿。
3. 整批重放会重复建档，因此同键只补失败项，预检后原商品变化时提示重新确认。

## Risks / Trade-offs

- [整批重放会重复建档] → 以「制造重复 SKU、修正后重复提交，并尝试无权限导出」验证：错误定位到行和字段，失败商品无半写，重跑不重复建档；越权导出被拒。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

导出双语两规格商品，修改一项市场价并插入一条重复 SKU，预检、修正、重复提交，再从原商品复制。

### Acceptance Criteria

1. 有效样本导出再导入后译文、图、币种及 SKU 关联一致。
2. 错误定位到行和字段，失败商品无半写，重跑不重复建档；越权导出被拒。
3. 复制草稿不直接销售或继承真实占用，发布前重新校验 SKU 和库存。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
