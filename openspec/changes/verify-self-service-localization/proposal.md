# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#136 F3 验收从商品草稿到多市场交易的全链路 E2E](https://github.com/durunsong/yoyo_mall/issues/136) · `YO-L10N-V1-F3` · `main`

## Why

先前 #56 证明中英与样本市场隔离链路，未证明新商品草稿自动翻译、关闭浏览器后处理和同一构建增加下一门语言。

## What Changes

本项是全部跨项 E2E 最终责任人。补自动化并实际运行：先用日语验证整链，再在同一构建和进程上仅靠管理端资源/配置增加法语；固定构建摘要、前后提交、数据集、外呼计数和旧数据升级/恢复证据。

**边界与兼容：** 只用隔离数据及获准测试环境，不连生产、不真实扣款或发信。可控替身用于故障与调用计数，真实翻译服务验证引用 C1 独立证据。#134 为另案上线阻断，不以此批替代。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `market-operations-verification`: 在同一集成版本中证明运营能够先开日语、再仅凭后台配置开法语，在不依赖实时翻译的情况下完成购物、通知与原币退款。

## Impact

`tests/e2e/batch.py`、`tests/e2e/` 的 `language-publication`、`translation-*`、`search-prompts`、`market-*`、`shopping-preferences` 等基线，隔离数据库、后台执行器、浏览器及外部服务测试适配。

直接前置：[#146 C4](https://github.com/durunsong/yoyo_mall/issues/146) `control-translation-usage`、[#157 F2](https://github.com/durunsong/yoyo_mall/issues/157) `guide-market-activation`。本项负责所有跨项 E2E，须集成全部前置版本；真实供应商联调证据来自 [#143 C1](https://github.com/durunsong/yoyo_mall/issues/143) `connect-translation-providers`。

复用记录：[#27](https://github.com/durunsong/yoyo_mall/issues/27)、[#56](https://github.com/durunsong/yoyo_mall/issues/56)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)、[#134](https://github.com/durunsong/yoyo_mall/issues/134)。
