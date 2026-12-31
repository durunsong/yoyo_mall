# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#156 F1 按市场复用语言和已验证的交易币种](https://github.com/durunsong/yoyo_mall/issues/156) · `YO-L10N-V1-F1` · `main`

## Why

市场已支持多语言多币和配送计价校验，但语言可用性、地区格式、展示与交易能力分散；有符号不表示能收款。

## What Changes

按市场明确默认及允许语言、推荐与手选优先级。统一现有币种的展示、交易能力、精度、舍入与支付/退款验证状态；基于已支持规则配置地址字段、邮编、电话、日期与金额格式。与价格、汇率、运费及税费校验联动。

**边界与兼容：** 仅复用已验证能力；保持 USD/EUR/GBP/JPY/CNY 及旧订单精度，未验证币种不能靠输入代码开通。新支付商、实名清关、新税制、真实资金操作不在本项。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `shopping-preferences`: 让市场复用已开放语言与经验证的交易币种，分开处理语言、币种和国家变更，保留原币精度及历史订单。
- `sales-market-eligibility`: 区分仅可展示和已验证可用于支付退款的币种，并在改变国家后重新检查销售与履约资格。

## Impact

`/admin/settings` 销售市场、`/api/admin/sales-markets`、`src/lib/{currency,shipping-address,shopping-preferences}.ts`、`server/{sales-market,shopping-preferences}.ts`、`payments/stripe-transition.ts`、地址/报价/订单消费者。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#149 D3](https://github.com/durunsong/yoyo_mall/issues/149) `publish-multilingual-products`、[#155 E5](https://github.com/durunsong/yoyo_mall/issues/155) `localize-shopping-and-notifications`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#3](https://github.com/durunsong/yoyo_mall/issues/3)、[#64](https://github.com/durunsong/yoyo_mall/issues/64)、[#65](https://github.com/durunsong/yoyo_mall/issues/65)、[#66](https://github.com/durunsong/yoyo_mall/issues/66)、[#67](https://github.com/durunsong/yoyo_mall/issues/67)、[#69](https://github.com/durunsong/yoyo_mall/issues/69)、[#70](https://github.com/durunsong/yoyo_mall/issues/70)、[#89](https://github.com/durunsong/yoyo_mall/issues/89)、[#90](https://github.com/durunsong/yoyo_mall/issues/90)。
