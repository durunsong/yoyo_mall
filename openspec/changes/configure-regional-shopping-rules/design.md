# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#156 F1 按市场复用语言和已验证的交易币种](https://github.com/durunsong/yoyo_mall/issues/156) · `YO-L10N-V1-F1` · `main`

## Context

市场已支持多语言多币和配送计价校验，但语言可用性、地区格式、展示与交易能力分散；有符号不表示能收款。

改动入口与消费方：`/admin/settings` 销售市场、`/api/admin/sales-markets`、`src/lib/{currency,shipping-address,shopping-preferences}.ts`、`server/{sales-market,shopping-preferences}.ts`、`payments/stripe-transition.ts`、地址/报价/订单消费者。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#149 D3](https://github.com/durunsong/yoyo_mall/issues/149) `publish-multilingual-products`、[#155 E5](https://github.com/durunsong/yoyo_mall/issues/155) `localize-shopping-and-notifications`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 让市场复用已开放语言与经验证的交易币种，分开处理语言、币种和国家变更，保留原币精度及历史订单。契约：[shopping-preferences](specs/shopping-preferences/spec.md)、[sales-market-eligibility](specs/sales-market-eligibility/spec.md)。

**非目标与兼容：** 仅复用已验证能力；保持 USD/EUR/GBP/JPY/CNY 及旧订单精度，未验证币种不能靠输入代码开通。新支付商、实名清关、新税制、真实资金操作不在本项。

## Decisions

从已验证能力取交集，不从地区格式推断可收款币种。语言只变文案与格式；币种经确认走既有重新报价，国家变化重验整条交易资格。复用支付与退款精度及舍入规则，不新增汇率计算。

按市场明确默认及允许语言、推荐与手选优先级。统一现有币种的展示、交易能力、精度、舍入与支付/退款验证状态；基于已支持规则配置地址字段、邮编、电话、日期与金额格式。与价格、汇率、运费及税费校验联动。

## Risks / Trade-offs

自动推荐覆盖用户选择或金额被重复换算 → 合法手选优先，报价绑定当前交易条件，旧单及退款用原币快照；缺定价、线路或不支持的规则明确拒绝。

## Migration Plan

旧市场未配置扩展字段时保持原口径；先对照 USD/EUR/GBP/JPY/CNY 和旧单，再启用样本市场。异常停用新增配置，不迁移历史金额。

## Verification

- **真实入口：** `/admin/settings` → 销售市场、配送/计价；店头偏好 → 商品 → `/cart` → `/checkout`、`/account/addresses`。
- **前置数据：** 日本 JPY、法国 EUR 和已有 US 双币测试市场；同一商品和固定地址，准备不可用线路、无价格及仅展示的币种。
- **操作：** 分别只切语言、同市场只切允许币种、换国家；填写当地地址，核对报价变化和旧订单。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only address cart market_currency market_price lanes landed refund`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 日语界面可配日元或保持已选允许币；只切语言不重报价、不改地址或价格；换币明确确认并重算，换国家重查禁售、配送、优惠与税费。
- **AC2** JPY 与 EUR 精度、舍入和历史原币正确；展示能力不能绕过支付白名单，缺价格、运费口径不符、无有效线路或特殊证件需求明确阻断。
- **AC3** 必填、邮编和电话校验匹配配置，禁用语言偏好回退不擅自切交易币；老市场未设置新字段仍可按原规则使用。
