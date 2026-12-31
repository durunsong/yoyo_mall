# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#147 D1 在编辑原页查看并修订各语种草稿](https://github.com/durunsong/yoyo_mall/issues/147) · `YO-L10N-V1-D1` · `main`

## Why

商品已有 CatalogEditor 和 SavedDrafts，但翻译字段、审核候选和任务刷新分散，无法在新增商品时统一处理多语言。 `products/page.tsx` 的新建初值与 resetForm 均填 PUBLISHED，不能用当前默认提交代替保存草稿。

## What Changes

抽出可复用多语言编辑区，以商品页接入为首例。显示源文、已发布值、候选、来源、字段状态、锁定及各语进度；自动翻译开关、保存草稿、一键翻译、单字段重译、手动修改/锁定、失败重试。未保存的新商品先明确保存快照再派发；页面更新不重置其他输入。

**边界与兼容：** 不要求跳转翻译中心，不强制等待所有语种，不根据每个按键调用服务；保存候选不等于发布。D2/D3 负责最终审核发布。

## Capabilities

### New Capabilities

- `inline-translation-editing`: 让运营留在资源编辑页查看、修改和保护各语种候选，任务状态更新不覆盖尚未保存的业务输入。

### Modified Capabilities

无。

## Impact

`src/app/admin/products/{page,catalog-editor}.tsx`、`src/app/admin/translations/{workbench,draft-actions,review-panel}.tsx`、目录翻译及任务接口。

直接前置：[#141 B2](https://github.com/durunsong/yoyo_mall/issues/141) `protect-manual-translation-edits`、[#145 C3](https://github.com/durunsong/yoyo_mall/issues/145) `enqueue-changed-translation-fields`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#58](https://github.com/durunsong/yoyo_mall/issues/58)、[#76](https://github.com/durunsong/yoyo_mall/issues/76)、[#79](https://github.com/durunsong/yoyo_mall/issues/79)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)。
