# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#58 翻译商品分类与规格](https://github.com/durunsong/yoyo_mall/issues/58) · `main` · A2（一期 · 动态内容双语化） · `YO-MARKETS-V1-A2`

## Context

Product、Category、ProductVariant、VariantAttribute 只存单份名称，英文页仍显示家具和 IKEA BILLY 书架。见[提案](proposal.md)及[行为契约](specs/catalog-translations/spec.md)。

- 入口与影响面：/admin/products、/api/products、/api/categories、prisma/schema.prisma、src/lib/server/{products,categories,variants}.ts、/categories、/products/[id]。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[enable-variant-purchasing](../../enable-variant-purchasing/proposal.md)（[#13](https://github.com/durunsong/yoyo_mall/issues/13)）、[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）、[unify-published-product-reviews](../../unify-published-product-reviews/proposal.md)（[#15](https://github.com/durunsong/yoyo_mall/issues/15)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 商品与规格的双语内容。按实体 ID＋语言保存商品及分类名称、描述、卖点、属性名值、规格、SEO 和图片替代文本。编辑页按语言保存及预览；统一公开查询和实时规格读取。旧值只作原文，提供可重跑的源语言确认与补录。

**Non-Goals:** 保留商品 ID、slug、品牌型号、SKU、库存、评价原文和旧接口；不复制商品，不改金额。

## Decisions

1. 按资源种类、稳定 ID、字段与语言保存译文及源版本，源语确认脚本按相同键重跑。
2. 在分类、商品编辑与预览中分语种提交增量；列表、详情、实时规格先执行原可见性规则再取译文。
3. 按名称关联会混淆同名规格，因此改名、排序和换图均按原 ID 追踪，不在译文上存库存或价格。

## Risks / Trade-offs

- [按名称关联会混淆同名规格] → 以「只改英文并清空一字段，再停用有译文的规格或商品」验证：修改一语不抹另一语；空翻译回退，未发布商品或停用规格不因有译文而公开。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

在商品管理为同一书架及白色规格录入 Furniture、IKEA BILLY Bookcase、White；切换中英文访问分类、列表、详情和规格图。

### Acceptance Criteria

1. 两语名称与图文对应，规格 ID、SKU 和可用库存完全相同。
2. 修改一语不抹另一语；空翻译回退，未发布商品或停用规格不因有译文而公开。
3. 旧库样本补录两次无重复，缺扩展表按旧读路径可看；保存失败不部分覆盖。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
