# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#157 F2 引导运营预览、检查并开通新市场](https://github.com/durunsong/yoyo_mall/issues/157) · `YO-L10N-V1-F2` · `main`

## Why

语言、市场、翻译和价格配送分别可管理，但缺少统一的配置入口和可逐项修复的上线判断。

## What Changes

以现有页面组成全球化入口与向导：创建停用市场或复制安全设置→选择/筹备语言→补译→选择已验证币种及规则→按国家/语言预览→服务端重新检查→确认发布/停用。列明阻断、可回退告警、原因和修复链接。

**边界与兼容：** 复制不继承上线状态、审批、渠道授权或未经核实的运费税费。语言发布不自动开市场，开市场不连带发布别的模块；预览不得进入公开缓存。

## Capabilities

### New Capabilities

- `market-activation-readiness`: 提供从停用市场草稿到预览、检查和启停的引导，最终确认时核对当前交易能力与内容审批，拒绝失效预览。

### Modified Capabilities

无。

## Impact

现有后台导航、`/admin/settings` 的语言和销售市场、`/admin/translations`、`/admin/products` 市场定价、配送和费用、装修预览、`/api/admin/sales-markets`。

直接前置：[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`、[#151 E1](https://github.com/durunsong/yoyo_mall/issues/151) `localize-search-discovery`、[#152 E2](https://github.com/durunsong/yoyo_mall/issues/152) `translate-versioned-merchandising`、[#153 E3](https://github.com/durunsong/yoyo_mall/issues/153) `translate-reviewed-store-pages`、[#154 E4](https://github.com/durunsong/yoyo_mall/issues/154) `translate-promotions-and-mail`、[#155 E5](https://github.com/durunsong/yoyo_mall/issues/155) `localize-shopping-and-notifications`、[#156 F1](https://github.com/durunsong/yoyo_mall/issues/156) `configure-regional-shopping-rules`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#57](https://github.com/durunsong/yoyo_mall/issues/57)、[#64](https://github.com/durunsong/yoyo_mall/issues/64)、[#74](https://github.com/durunsong/yoyo_mall/issues/74)、[#79](https://github.com/durunsong/yoyo_mall/issues/79)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)、[#89](https://github.com/durunsong/yoyo_mall/issues/89)、[#90](https://github.com/durunsong/yoyo_mall/issues/90)。
