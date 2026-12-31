# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#149 D3 保存并发布同一商品的多语言版本](https://github.com/durunsong/yoyo_mall/issues/149) · `YO-L10N-V1-D3` · `main`

## Context

商品编辑、目录译文发布和前台消费各自存在，缺少新建草稿到可选语言上线的一次明确操作。

改动入口与消费方：`/admin/products` 商品与分类编辑、`sku-editor.tsx`、商品读写 API、`catalog-content.ts`、`src/lib/server/products.ts`、分类列表/详情、商品详情与购物车。

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 让同一商品按选定就绪语言一致发布，保留规格身份、库存和交易条件，未发布改稿对顾客不可见。契约：[catalog-translations](specs/catalog-translations/spec.md)。

**非目标与兼容：** 不复制商品、SKU、库存或分类，不把颜色译名当规格主键；不翻译价格、库存、尺码编码和型号。未选语言保留安全旧版或明确回退；不绕过销售时段、市场禁售或角色审批。

## Decisions

新建明确保存非公开快照，在售改稿不覆盖公开源文。发布时校验商品快照和所选语言修订，在同一提交中切换可售版本与所选译文；复用 D2 门禁而非先上架再补译。

接通名称、短描述、详情、卖点、SEO、分类、可译规格名及属性值。发布前列出语言/字段就绪情况，允许等待或只选就绪版本；保存并发布时对同一商品和所选版本做一致性检查，按已发布字段读取。可选缺项按目标语→可用默认语→原文，关键缺项不得被标成就绪。

## Risks / Trade-offs

规格译名重名或迟到任务造成串货 → 以商品、分类、规格及选项稳定 ID 关联，购买仍按原 SKU 校验，缺必填或关键事实失效拒绝对应版本。

## Migration Plan

旧中英商品映射到当前有效版，不复制 SKU；核对上架状态和库存。出错时撤销未提交切换，已发布内容按 D2 恢复可用版，不回写库存或历史订单。

## Verification

- **真实入口：** `/admin/products` → 添加商品 → 保存草稿/一键翻译 → 原页改稿 → 保存并发布；商城分类 → `/{locale}/products/{slug}` → `/cart`。
- **前置数据：** 上架条件满足的中文 T 恤，黑/白及 S/M 两规格，英日已就绪、法语仍运行；固定市场、价格与库存。
- **操作：** 预览并改日语名称，只发布中英日；匿名用户切换语言、选黑色 M 加购；补法语后单独发布，再改一项关键属性。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog visibility variant cart locale`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 发布前游客不可见，发布后详情、分类、列表和购物车显示同一已审版本，日语为人工修订值；法语候选不泄漏，补发不改其他版本。
- **AC2** 切换前后商品、规格 ID、选项、库存、数量、价格与币种一致；禁售、下架、必填缺失及过期组不能绕过检查。
- **AC3** 模拟发布中断无部分上架，重复提交不重复建品；旧双语商品和按 ID 访问仍可用，验证公开 API 与刷新后结果。
- **AC4** 对已上架商品修改文案并只保存草稿：另一匿名会话仍读到安全的已发布版本，原商品不被误下架、未审改稿不提前曝光。确认发布后才切换；列表批量上架和旧直写入口也不得绕过。
