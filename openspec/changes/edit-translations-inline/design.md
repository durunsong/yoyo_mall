# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#147 D1 在编辑原页查看并修订各语种草稿](https://github.com/durunsong/yoyo_mall/issues/147) · `YO-L10N-V1-D1` · `main`

## Context

商品已有 CatalogEditor 和 SavedDrafts，但翻译字段、审核候选和任务刷新分散，无法在新增商品时统一处理多语言。 `products/page.tsx` 的新建初值与 resetForm 均填 PUBLISHED，不能用当前默认提交代替保存草稿。

改动入口与消费方：`src/app/admin/products/{page,catalog-editor}.tsx`、`src/app/admin/translations/{workbench,draft-actions,review-panel}.tsx`、目录翻译及任务接口。

直接前置：[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`、[#145 C3](https://github.com/durunsong/yoyo_mall/issues/145) `enqueue-changed-translation-fields`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 让运营留在资源编辑页查看、修改和保护各语种候选，任务状态更新不覆盖尚未保存的业务输入。契约：[inline-translation-editing](specs/inline-translation-editing/spec.md)。

**非目标与兼容：** 不要求跳转翻译中心，不强制等待所有语种，不根据每个按键调用服务；保存候选不等于发布。D2/D3 负责最终审核发布。

## Decisions

按资源、语言和字段分离服务器快照、本地改稿与任务状态，更新时只合并仍匹配版本的未编辑字段。与重新载入整份表单相比，这能保留价格库存及输入焦点。

抽出可复用多语言编辑区，以商品页接入为首例。显示源文、已发布值、候选、来源、字段状态、锁定及各语进度；自动翻译开关、保存草稿、一键翻译、单字段重译、手动修改/锁定、失败重试。未保存的新商品先明确保存快照再派发；页面更新不重置其他输入。

## Risks / Trade-offs

新建默认发布或异步刷新丢稿 → 明确区分保存草稿与发布，新增和重置均走草稿路径；离开有未存输入时提供保留或放弃选择。

## Migration Plan

先用商品接入并保留原审核入口；若撤下内嵌区，按资源键回到翻译中心，已存候选、锁与原文不变。

## Verification

- **真实入口：** `/admin/products` → 添加商品，继续在同一编辑页；`/admin/products?id={id}` → 重开。
- **前置数据：** 含颜色、尺码和库存的中文商品，英语、日语、法语三个目标；一项慢、一项失败，另有人工锁。
- **操作：** 保存草稿后编辑价格库存，切换语言查看返回值，手改日语标题并保存，重译一项、切换标签再重开。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog variant`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 无需跳页可查看、修改及持久化逐字段草稿；未保存切换有保护，迟到结果不覆盖输入、库存或已锁译文。
- **AC2** 单语失败可单独重试或手填，服务关闭仍能保存；草稿在公开商品接口和搜索不可见。
- **AC3** 键盘和窄屏可切换/操作，错误定位到语言与字段；接入第二种样例资源无需复制任务和锁定逻辑。
- **AC4** 新建时直接点一键翻译或保存草稿，检查创建请求、数据库状态和匿名详情：必须只形成 DRAFT，不能沿用表单的 PUBLISHED 默认值。保存一次后反复翻译不重复建品。
