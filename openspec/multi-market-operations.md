# 打通多市场运营

[#55 GitHub 批次总览](https://github.com/durunsong/yoyo_mall/issues/55) · `YO-MARKETS-V1-INDEX` · 目标分支 `main` · [需求核对基线 bbf3595](https://github.com/durunsong/yoyo_mall/commit/bbf35959b6eddd831f654e921e5652aa15930ae2)

让运营人员只维护一套商品和库存，按语言发布内容、按市场定价和投放。顾客能用中英文搜到同一商品，单独选择配送地区、语言和交易币种，按确认的报价付款、退换。商家可从订单追到原币流水及报表。

## 第三步执行清单

39 个子 Issue 对应 39 个 Change，无合并或拆分。#55 只作索引，#56 是六期收口而非第七期。每个目录含 `.openspec.yaml`、提案、设计、场景规格和任务清单。点击 Change ID 查看提案；「验收」保留 Issue 条件与样本，「任务」用于接续实现。[集成验收记录](changes/verify-market-operations-e2e/evidence.md)列出实测版本和未验外部项，PR 创建不代表已上线。

- **推荐串行顺序**：A1–A7 → B1–B8 → C1–C7 → D1–D3 → E1–E7 → F1–F6 → G1。阶段内可并行处理直接前置已满足的项，触及同一交易、页面或测试入口时串行整合；前置指已具备可复验的实现，并非仅有提案。
- **基线与查重**：先对照 #55 的原生子项、编号、追踪标识与需求，再查当前及归档目录。沿用[上一批购物履约索引](shopping-fulfillment.md)、[复核记录](shopping-fulfillment-review-2026-12-29.md)和[单品牌设计](../docs/superpowers/specs/2026-08-29-independent-store-design.md)，不按旧单开关状态重复开发。保留[购物车同步](specs/cart-synchronization/spec.md)与[账户会话](specs/account-settings-session/spec.md)的既有要求。
- **本次补齐的验收**：[#67](https://github.com/durunsong/yoyo_mall/issues/67) 选择偏好 → [#69](https://github.com/durunsong/yoyo_mall/issues/69) 购物车重算 → [#70](https://github.com/durunsong/yoyo_mall/issues/70) 报价与原币收退 → [#56](https://github.com/durunsong/yoyo_mall/issues/56) 全链路。固定市场、地址、语言，只改允许的交易币种；与切换市场、只切语言分别验证。共 125 条 Issue 验收条件。

### 一期 · 动态内容双语化

| 编号 | 子 Issue | Change ID | 直接前置 | 接续 | PR |
| --- | --- | --- | --- | --- | --- |
| A1 | [#57 管理可发布语言与缺译回退](https://github.com/durunsong/yoyo_mall/issues/57) | [publish-storefront-languages](changes/publish-storefront-languages/proposal.md) | 无 | [验收](changes/publish-storefront-languages/design.md) · [规格](changes/publish-storefront-languages/specs/language-publication/spec.md) · [任务](changes/publish-storefront-languages/tasks.md) | [#95](https://github.com/durunsong/yoyo_mall/pull/95) |
| A2 | [#58 翻译商品分类与规格](https://github.com/durunsong/yoyo_mall/issues/58) | [localize-catalog-content](changes/localize-catalog-content/proposal.md) | A1 | [验收](changes/localize-catalog-content/design.md) · [规格](changes/localize-catalog-content/specs/catalog-translations/spec.md) · [任务](changes/localize-catalog-content/tasks.md) | [#96](https://github.com/durunsong/yoyo_mall/pull/96) |
| A3 | [#59 让中英文搜索命中同一商品](https://github.com/durunsong/yoyo_mall/issues/59) | [unify-bilingual-product-search](changes/unify-bilingual-product-search/proposal.md) | A2 | [验收](changes/unify-bilingual-product-search/design.md) · [规格](changes/unify-bilingual-product-search/specs/multilingual-catalog-search/spec.md) · [任务](changes/unify-bilingual-product-search/tasks.md) | [#97](https://github.com/durunsong/yoyo_mall/pull/97) |
| A4 | [#60 配置双语热搜与搜索提示](https://github.com/durunsong/yoyo_mall/issues/60) | [configure-localized-search-prompts](changes/configure-localized-search-prompts/proposal.md) | A3 | [验收](changes/configure-localized-search-prompts/design.md) · [规格](changes/configure-localized-search-prompts/specs/localized-search-prompts/spec.md) · [任务](changes/configure-localized-search-prompts/tasks.md) | [#98](https://github.com/durunsong/yoyo_mall/pull/98) |
| A5 | [#61 翻译首页与商详运营配置](https://github.com/durunsong/yoyo_mall/issues/61) | [localize-storefront-campaign-content](changes/localize-storefront-campaign-content/proposal.md) | A1 | [验收](changes/localize-storefront-campaign-content/design.md) · [规格](changes/localize-storefront-campaign-content/specs/merchandising-translations/spec.md) · [任务](changes/localize-storefront-campaign-content/tasks.md) | [#99](https://github.com/durunsong/yoyo_mall/pull/99) |
| A6 | [#62 统一导航页脚与服务内容翻译](https://github.com/durunsong/yoyo_mall/issues/62) | [localize-navigation-and-policies](changes/localize-navigation-and-policies/proposal.md) | A1 | [验收](changes/localize-navigation-and-policies/design.md) · [规格](changes/localize-navigation-and-policies/specs/service-content-localization/spec.md) · [任务](changes/localize-navigation-and-policies/tasks.md) | [#100](https://github.com/durunsong/yoyo_mall/pull/100) |
| A7 | [#63 贯通购物与订单消息语言](https://github.com/durunsong/yoyo_mall/issues/63) | [localize-order-communications](changes/localize-order-communications/proposal.md) | A2 | [验收](changes/localize-order-communications/design.md) · [规格](changes/localize-order-communications/specs/order-communication-language/spec.md) · [任务](changes/localize-order-communications/tasks.md) | [#101](https://github.com/durunsong/yoyo_mall/pull/101) |

### 二期 · 多市场定价与交易

| 编号 | 子 Issue | Change ID | 直接前置 | 接续 | PR |
| --- | --- | --- | --- | --- | --- |
| B1 | [#64 管理销售市场和可用币种](https://github.com/durunsong/yoyo_mall/issues/64) | [configure-sales-markets](changes/configure-sales-markets/proposal.md) | A1 | [验收](changes/configure-sales-markets/design.md) · [规格](changes/configure-sales-markets/specs/sales-market-eligibility/spec.md) · [任务](changes/configure-sales-markets/tasks.md) | [#102](https://github.com/durunsong/yoyo_mall/pull/102) |
| B2 | [#65 维护可追溯的手动汇率与舍入](https://github.com/durunsong/yoyo_mall/issues/65) | [version-manual-exchange-rates](changes/version-manual-exchange-rates/proposal.md) | B1 | [验收](changes/version-manual-exchange-rates/design.md) · [规格](changes/version-manual-exchange-rates/specs/exchange-rate-policy/spec.md) · [任务](changes/version-manual-exchange-rates/tasks.md) | [#103](https://github.com/durunsong/yoyo_mall/pull/103) |
| B3 | [#66 按商品和规格制定市场售价](https://github.com/durunsong/yoyo_mall/issues/66) | [price-market-sellable-units](changes/price-market-sellable-units/proposal.md) | B2、A2 | [验收](changes/price-market-sellable-units/design.md) · [规格](changes/price-market-sellable-units/specs/market-price-lists/spec.md) · [任务](changes/price-market-sellable-units/tasks.md) | [#104](https://github.com/durunsong/yoyo_mall/pull/104) |
| B4 | [#67 切换地区语言与交易币种](https://github.com/durunsong/yoyo_mall/issues/67) | [select-shopping-preferences](changes/select-shopping-preferences/proposal.md) | B1、A4、A7 | [验收](changes/select-shopping-preferences/design.md) · [规格](changes/select-shopping-preferences/specs/shopping-preferences/spec.md) · [任务](changes/select-shopping-preferences/tasks.md) | [#105](https://github.com/durunsong/yoyo_mall/pull/105) |
| B5 | [#68 统一市场商品展示与价格筛选](https://github.com/durunsong/yoyo_mall/issues/68) | [align-market-catalog-prices](changes/align-market-catalog-prices/proposal.md) | B3、B4、A5 | [验收](changes/align-market-catalog-prices/design.md) · [规格](changes/align-market-catalog-prices/specs/market-catalog-pricing/spec.md) · [任务](changes/align-market-catalog-prices/tasks.md) | [#106](https://github.com/durunsong/yoyo_mall/pull/106) |
| B6 | [#69 切换市场时重算购物车与优惠](https://github.com/durunsong/yoyo_mall/issues/69) | [reprice-cart-on-market-change](changes/reprice-cart-on-market-change/proposal.md) | B5 | [验收](changes/reprice-cart-on-market-change/design.md) · [规格](changes/reprice-cart-on-market-change/specs/cart-market-repricing/spec.md) · [任务](changes/reprice-cart-on-market-change/tasks.md) | [#107](https://github.com/durunsong/yoyo_mall/pull/107) |
| B7 | [#70 锁定市场报价并按原币收退](https://github.com/durunsong/yoyo_mall/issues/70) | [freeze-market-checkout-prices](changes/freeze-market-checkout-prices/proposal.md) | B6 | [验收](changes/freeze-market-checkout-prices/design.md) · [规格](changes/freeze-market-checkout-prices/specs/market-order-settlement/spec.md) · [任务](changes/freeze-market-checkout-prices/tasks.md) | [#108](https://github.com/durunsong/yoyo_mall/pull/108) |
| B8 | [#71 自动更新汇率并支持人工接管](https://github.com/durunsong/yoyo_mall/issues/71) | [automate-exchange-rate-updates](changes/automate-exchange-rate-updates/proposal.md) | B2 | [验收](changes/automate-exchange-rate-updates/design.md) · [规格](changes/automate-exchange-rate-updates/specs/exchange-rate-refresh/spec.md) · [任务](changes/automate-exchange-rate-updates/tasks.md) | [#109](https://github.com/durunsong/yoyo_mall/pull/109) |

### 三期 · 后台与店铺装修

| 编号 | 子 Issue | Change ID | 直接前置 | 接续 | PR |
| --- | --- | --- | --- | --- | --- |
| C1 | [#72 重组后台工作台与功能导航](https://github.com/durunsong/yoyo_mall/issues/72) | [reorganize-admin-navigation](changes/reorganize-admin-navigation/proposal.md) | 无 | [验收](changes/reorganize-admin-navigation/design.md) · [规格](changes/reorganize-admin-navigation/specs/admin-navigation/spec.md) · [任务](changes/reorganize-admin-navigation/tasks.md) | [#110](https://github.com/durunsong/yoyo_mall/pull/110) |
| C2 | [#73 补齐首页三类模块的前台展示](https://github.com/durunsong/yoyo_mall/issues/73) | [render-merchandising-modules](changes/render-merchandising-modules/proposal.md) | A5、B5、C1 | [验收](changes/render-merchandising-modules/design.md) · [规格](changes/render-merchandising-modules/specs/homepage-module-rendering/spec.md) · [任务](changes/render-merchandising-modules/tasks.md) | [#111](https://github.com/durunsong/yoyo_mall/pull/111) |
| C3 | [#74 按市场预览定时发布并恢复装修版本](https://github.com/durunsong/yoyo_mall/issues/74) | [schedule-market-home-releases](changes/schedule-market-home-releases/proposal.md) | C2、B4 | [验收](changes/schedule-market-home-releases/design.md) · [规格](changes/schedule-market-home-releases/specs/market-home-releases/spec.md) · [任务](changes/schedule-market-home-releases/tasks.md) | [#112](https://github.com/durunsong/yoyo_mall/pull/112) |
| C4 | [#75 管理店铺导航自定义页面与本地化素材](https://github.com/durunsong/yoyo_mall/issues/75) | [publish-localized-store-pages](changes/publish-localized-store-pages/proposal.md) | C1、A6、B1 | [验收](changes/publish-localized-store-pages/design.md) · [规格](changes/publish-localized-store-pages/specs/localized-store-pages/spec.md) · [任务](changes/publish-localized-store-pages/tasks.md) | [#113](https://github.com/durunsong/yoyo_mall/pull/113) |
| C5 | [#76 统一商品编辑与库存预警](https://github.com/durunsong/yoyo_mall/issues/76) | [streamline-product-inventory-editing](changes/streamline-product-inventory-editing/proposal.md) | C1、A2、B3 | [验收](changes/streamline-product-inventory-editing/design.md) · [规格](changes/streamline-product-inventory-editing/specs/product-operations/spec.md) · [任务](changes/streamline-product-inventory-editing/tasks.md) | [#114](https://github.com/durunsong/yoyo_mall/pull/114) |
| C6 | [#77 批量导入导出并复制商品](https://github.com/durunsong/yoyo_mall/issues/77) | [import-and-copy-catalog](changes/import-and-copy-catalog/proposal.md) | C5 | [验收](changes/import-and-copy-catalog/design.md) · [规格](changes/import-and-copy-catalog/specs/catalog-batch-transfer/spec.md) · [任务](changes/import-and-copy-catalog/tasks.md) | [#115](https://github.com/durunsong/yoyo_mall/pull/115) |
| C7 | [#78 审计后台敏感操作与管理权限](https://github.com/durunsong/yoyo_mall/issues/78) | [audit-admin-operations](changes/audit-admin-operations/proposal.md) | C1 | [验收](changes/audit-admin-operations/design.md) · [规格](changes/audit-admin-operations/specs/admin-operation-audit/spec.md) · [任务](changes/audit-admin-operations/tasks.md) | [#116](https://github.com/durunsong/yoyo_mall/pull/116) |

### 四期 · AI 翻译与审核

| 编号 | 子 Issue | Change ID | 直接前置 | 接续 | PR |
| --- | --- | --- | --- | --- | --- |
| D1 | [#79 集中盘点缺译与过期译文](https://github.com/durunsong/yoyo_mall/issues/79) | [track-translation-coverage](changes/track-translation-coverage/proposal.md) | A2、A4、A5、A6、A7、C1 | [验收](changes/track-translation-coverage/design.md) · [规格](changes/track-translation-coverage/specs/translation-coverage/spec.md) · [任务](changes/track-translation-coverage/tasks.md) | [#117](https://github.com/durunsong/yoyo_mall/pull/117) |
| D2 | [#80 批量生成受保护的 AI 翻译草稿](https://github.com/durunsong/yoyo_mall/issues/80) | [draft-protected-ai-translations](changes/draft-protected-ai-translations/proposal.md) | D1 | [验收](changes/draft-protected-ai-translations/design.md) · [规格](changes/draft-protected-ai-translations/specs/translation-drafting/spec.md) · [任务](changes/draft-protected-ai-translations/tasks.md) | [#118](https://github.com/durunsong/yoyo_mall/pull/118) |
| D3 | [#81 审核发布并恢复翻译版本](https://github.com/durunsong/yoyo_mall/issues/81) | [review-translation-releases](changes/review-translation-releases/proposal.md) | D2、C3、C4、C7 | [验收](changes/review-translation-releases/design.md) · [规格](changes/review-translation-releases/specs/translation-release-review/spec.md) · [任务](changes/review-translation-releases/tasks.md) | [#119](https://github.com/durunsong/yoyo_mall/pull/119) |

### 五期 · 搜索、SEO 与营销

| 编号 | 子 Issue | Change ID | 直接前置 | 接续 | PR |
| --- | --- | --- | --- | --- | --- |
| E1 | [#82 按市场提供搜索联想和零结果推荐](https://github.com/durunsong/yoyo_mall/issues/82) | [extend-market-search-discovery](changes/extend-market-search-discovery/proposal.md) | A4、B5、C1 | [验收](changes/extend-market-search-discovery/design.md) · [规格](changes/extend-market-search-discovery/specs/market-search-suggestions/spec.md) · [任务](changes/extend-market-search-discovery/tasks.md) | [#120](https://github.com/durunsong/yoyo_mall/pull/120) |
| E2 | [#83 统计热词与无结果搜索](https://github.com/durunsong/yoyo_mall/issues/83) | [measure-search-outcomes](changes/measure-search-outcomes/proposal.md) | E1 | [验收](changes/measure-search-outcomes/design.md) · [规格](changes/measure-search-outcomes/specs/search-outcome-analytics/spec.md) · [任务](changes/measure-search-outcomes/tasks.md) | [#121](https://github.com/durunsong/yoyo_mall/pull/121) |
| E3 | [#84 让语言化商品与分类链接可分享](https://github.com/durunsong/yoyo_mall/issues/84) | [enable-localized-catalog-links](changes/enable-localized-catalog-links/proposal.md) | A2、B4、C4 | [验收](changes/enable-localized-catalog-links/design.md) · [规格](changes/enable-localized-catalog-links/specs/localized-catalog-routing/spec.md) · [任务](changes/enable-localized-catalog-links/tasks.md) | [#122](https://github.com/durunsong/yoyo_mall/pull/122) |
| E4 | [#85 统一多语言索引与商品分享卡](https://github.com/durunsong/yoyo_mall/issues/85) | [publish-localized-search-metadata](changes/publish-localized-search-metadata/proposal.md) | E3、B5、D3 | [验收](changes/publish-localized-search-metadata/design.md) · [规格](changes/publish-localized-search-metadata/specs/localized-search-indexing/spec.md) · [任务](changes/publish-localized-search-metadata/tasks.md) | [#123](https://github.com/durunsong/yoyo_mall/pull/123) |
| E5 | [#86 按市场投放优惠券和促销活动](https://github.com/durunsong/yoyo_mall/issues/86) | [target-market-promotions](changes/target-market-promotions/proposal.md) | B7、C3、D1 | [验收](changes/target-market-promotions/design.md) · [规格](changes/target-market-promotions/specs/market-promotion-eligibility/spec.md) · [任务](changes/target-market-promotions/tasks.md) | [#124](https://github.com/durunsong/yoyo_mall/pull/124) |
| E6 | [#87 维护客户分组与订阅受众](https://github.com/durunsong/yoyo_mall/issues/87) | [segment-consenting-customers](changes/segment-consenting-customers/proposal.md) | C1、C7、B1 | [验收](changes/segment-consenting-customers/design.md) · [规格](changes/segment-consenting-customers/specs/marketing-audiences/spec.md) · [任务](changes/segment-consenting-customers/tasks.md) | [#125](https://github.com/durunsong/yoyo_mall/pull/125) |
| E7 | [#88 按语言审核并发送营销邮件](https://github.com/durunsong/yoyo_mall/issues/88) | [deliver-reviewed-market-email](changes/deliver-reviewed-market-email/proposal.md) | E6、E5、D3 | [验收](changes/deliver-reviewed-market-email/design.md) · [规格](changes/deliver-reviewed-market-email/specs/localized-campaign-delivery/spec.md) · [任务](changes/deliver-reviewed-market-email/tasks.md) | [#126](https://github.com/durunsong/yoyo_mall/pull/126) |

### 六期 · 物流、税费、售后与分析

| 编号 | 子 Issue | Change ID | 直接前置 | 接续 | PR |
| --- | --- | --- | --- | --- | --- |
| F1 | [#89 配置国际配送区域与运费试算](https://github.com/durunsong/yoyo_mall/issues/89) | [configure-shipping-lanes](changes/configure-shipping-lanes/proposal.md) | B7、C1、A6 | [验收](changes/configure-shipping-lanes/design.md) · [规格](changes/configure-shipping-lanes/specs/market-shipping-rates/spec.md) · [任务](changes/configure-shipping-lanes/tasks.md) | [#127](https://github.com/durunsong/yoyo_mall/pull/127) |
| F2 | [#90 核验税费关税保险与到手价](https://github.com/durunsong/yoyo_mall/issues/90) | [validate-landed-cost-policies](changes/validate-landed-cost-policies/proposal.md) | F1 | [验收](changes/validate-landed-cost-policies/design.md) · [规格](changes/validate-landed-cost-policies/specs/landed-cost-policy/spec.md) · [任务](changes/validate-landed-cost-policies/tasks.md) | [#128](https://github.com/durunsong/yoyo_mall/pull/128) |
| F3 | [#91 让跨境包裹进度可追踪](https://github.com/durunsong/yoyo_mall/issues/91) | [track-cross-border-shipments](changes/track-cross-border-shipments/proposal.md) | F1、A7 | [验收](changes/track-cross-border-shipments/design.md) · [规格](changes/track-cross-border-shipments/specs/shipment-progress/spec.md) · [任务](changes/track-cross-border-shipments/tasks.md) | [#129](https://github.com/durunsong/yoyo_mall/pull/129) |
| F4 | [#92 跟踪退换申请与原币退款](https://github.com/durunsong/yoyo_mall/issues/92) | [manage-cross-border-returns](changes/manage-cross-border-returns/proposal.md) | F3、F2、C7 | [验收](changes/manage-cross-border-returns/design.md) · [规格](changes/manage-cross-border-returns/specs/order-line-aftercare/spec.md) · [任务](changes/manage-cross-border-returns/tasks.md) | [#130](https://github.com/durunsong/yoyo_mall/pull/130) |
| F5 | [#93 按市场核对原币与报表折算](https://github.com/durunsong/yoyo_mall/issues/93) | [reconcile-market-reporting-currencies](changes/reconcile-market-reporting-currencies/proposal.md) | B7、B8、F4 | [验收](changes/reconcile-market-reporting-currencies/design.md) · [规格](changes/reconcile-market-reporting-currencies/specs/market-currency-reporting/spec.md) · [任务](changes/reconcile-market-reporting-currencies/tasks.md) | [#131](https://github.com/durunsong/yoyo_mall/pull/131) |
| F6 | [#94 分析市场转化商品和经营异常](https://github.com/durunsong/yoyo_mall/issues/94) | [analyze-market-conversion](changes/analyze-market-conversion/proposal.md) | E2、E7、F5 | [验收](changes/analyze-market-conversion/design.md) · [规格](changes/analyze-market-conversion/specs/market-performance-analysis/spec.md) · [任务](changes/analyze-market-conversion/tasks.md) | [#132](https://github.com/durunsong/yoyo_mall/pull/132) |

### 六期收口 · 跨期 E2E

| 编号 | 子 Issue | Change ID | 直接前置 | 接续 | PR |
| --- | --- | --- | --- | --- | --- |
| G1 | [#56 验收六期多市场经营全链路 E2E](https://github.com/durunsong/yoyo_mall/issues/56) | [verify-market-operations-e2e](changes/verify-market-operations-e2e/proposal.md) | A1–F6 全部 38 项 | [验收](changes/verify-market-operations-e2e/design.md) · [规格](changes/verify-market-operations-e2e/specs/market-operations-verification/spec.md) · [任务](changes/verify-market-operations-e2e/tasks.md) | [见 #56 回填](https://github.com/durunsong/yoyo_mall/issues/56) |

## 跨项交接与放行条件

1. **内容与搜索**：A1 统一语言及回退；A2 商品实体不复制，A3/A4 与 E1/E2 共享命中集。A5/A6 的稳定内容标识交给 C2–C4；D1–D3 只发布已审核字段，不能夹带装修草稿。A7 的交易通知与 E7 营销许可分开。后加资源沿用缺译登记、发布和 C7 审计。
2. **市场与交易**：B1–B3 先打通手工定价。B4 的选择不改地址，B5 不做浏览器换算；有购物车时 B6 先试算再确认。B7 未验证前不开放多币实购。B8 仅依赖 B2，可独立接入，不阻断手动闭环。E5、F1 和 F2 接入同一服务端报价与订单事务后，逐次重跑带券购物篮、旧报价拒绝和预留幂等。
3. **履约与分析**：F3 复用 A7 和已有发货动作；F4 复用原币退款流水。F5 按事件核账，F6 分析不能替代资金凭证。汇率、税费、保险、法定政策、报表口径和外部源未核准时保持相应功能关闭、未覆盖或人工处理，不猜测真实值。
4. **总验收**：[G1 运行矩阵](changes/verify-market-operations-e2e/design.md)与[实现及实跑任务](changes/verify-market-operations-e2e/tasks.md)负责六段、同市场只换币、不中断的交易旅程和新旧库演练。保留 [#27 回归与既有阻断](changes/verify-shopping-fulfillment-e2e/evidence.md)，逐项记录实际证据，缺授权不算通过。

## 隔离与验证约定

- 接续时在仓库根运行 `openspec status --change <change-id>` 及 `openspec validate <change-id> --strict`，检查依赖及当前差异。原有目录和 PR 保持不动；实现后更新本项任务及证据，不在规划阶段勾选。
- 先为本项可观察行为补最小失败测试，再逐步实现。单测用 `pnpm exec jest --runInBand` 配合目标文件；涉及数据库只在隔离入口中运行。新增集成套件需同步 [batch.py](../tests/e2e/batch.py) 的分库清单、开关和路由检查，新增浏览器套件登记 `CASES`，核对实际执行数，不以被跳过的用例充数。
- `python3 tests/e2e/batch.py --only jest …` 中现有浏览器名称用于旧流程回归，不代替新增测试。使用无私密配置的隔离检出、本机 Docker 临时 PostgreSQL 和可用的浏览器环境。重放仓库迁移，校验旧数据和唯一索引，禁止用结构推送绕过历史。只使用合成地址、金额、订单与受众。
- 新功能失败时停用新增写入，保留原文、历史查单、补付、退款与对账；资金操作按业务键幂等，外部结果不明先核对再补偿。不操作生产库、不触发部署、不真实扣款或群发，不将替身当作真实渠道验证。全库校验用 `openspec validate --all --strict`。
