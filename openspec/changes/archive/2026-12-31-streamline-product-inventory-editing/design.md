# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#76 统一商品编辑与库存预警](https://github.com/durunsong/yoyo_mall/issues/76) · `main` · C5（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C5`

## Context

商品表单集中在商品页，前台已有规格、库存预留和评价能力，需要按运营任务组织。见[提案](proposal.md)及[行为契约](specs/product-operations/spec.md)。

- 入口与影响面：/admin/products、/api/products/[id]、/api/categories、ProductVariant、VariantAttribute、Inventory、/api/admin/notifications。
- 直接前置：[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[B3 #66 price-market-sellable-units](../2026-12-31-price-market-sellable-units/proposal.md)。
- 已合入的复用基线：[track-order-line-reservations](../../track-order-line-reservations/proposal.md)（[#7](https://github.com/durunsong/yoyo_mall/issues/7)）、[enable-variant-purchasing](../../enable-variant-purchasing/proposal.md)（[#13](https://github.com/durunsong/yoyo_mall/issues/13)）、[unify-published-product-reviews](../../unify-published-product-reviews/proposal.md)（[#15](https://github.com/durunsong/yoyo_mall/issues/15)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 分区编辑、上下架与库存预警。按基础、媒体、规格库存、市场定价、翻译、物流、SEO、销售范围分区；提供分类、品牌与属性维护入口，SKU 对应独立价、图、库存和开关。按可售库存与可配置阈值预警，支持定时上下架和关联评价查看。

**Non-Goals:** 不另建库存账或重做评价审核；不覆盖已预留数量，不默认启用预售。旧单规格可读。

## Decisions

1. 按基础、媒体、规格、价格、翻译、物流、SEO、销售范围分区维护草稿，提交时关联稳定 SKU 和版本。
2. 按上架时段及市场判可售；用现有库存减预留计算预警，记录阈值穿越，释放后重置提醒条件。
3. 整表覆盖会抹掉并发预留，因此只更新授权字段并事务核对库存下限，不写预留账。

## Risks / Trade-offs

- [整表覆盖会抹掉并发预留] → 以「提交重复 SKU、无效属性及小于预留量的库存」验证：重复 SKU、无效属性及低于已预留量的库存调整失败，不丢其他页签草稿。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

新增一商品两规格，设置不同图、价、数量和可售区，按时上架；制造一次预留跨过阈值，再释放并下架。

### Acceptance Criteria

1. 前台只显示到期且可售规格，切换后图价库存准确；列表注明币种。
2. 重复 SKU、无效属性及低于已预留量的库存调整失败，不丢其他页签草稿。
3. 阈值穿越仅提醒一次，可核对预留与可售量，停用后不能新购，旧单与评价关联保留。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
