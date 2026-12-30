# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#56 验收六期多市场经营全链路 E2E](https://github.com/durunsong/yoyo_mall/issues/56) · `main` · G1（六期收口 · 跨期 E2E） · `YO-MARKETS-V1-G1`

直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)、[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[A3 #59 unify-bilingual-product-search](../2026-12-31-unify-bilingual-product-search/proposal.md)、[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)、[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)、[B2 #65 version-manual-exchange-rates](../2026-12-31-version-manual-exchange-rates/proposal.md)、[B3 #66 price-market-sellable-units](../2026-12-31-price-market-sellable-units/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[B6 #69 reprice-cart-on-market-change](../2026-12-31-reprice-cart-on-market-change/proposal.md)、[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[B8 #71 automate-exchange-rate-updates](../2026-12-31-automate-exchange-rate-updates/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[C2 #73 render-merchandising-modules](../2026-12-31-render-merchandising-modules/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)、[C5 #76 streamline-product-inventory-editing](../2026-12-31-streamline-product-inventory-editing/proposal.md)、[C6 #77 import-and-copy-catalog](../2026-12-31-import-and-copy-catalog/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)、[D1 #79 track-translation-coverage](../2026-12-31-track-translation-coverage/proposal.md)、[D2 #80 draft-protected-ai-translations](../2026-12-31-draft-protected-ai-translations/proposal.md)、[D3 #81 review-translation-releases](../2026-12-31-review-translation-releases/proposal.md)、[E1 #82 extend-market-search-discovery](../2026-12-31-extend-market-search-discovery/proposal.md)、[E2 #83 measure-search-outcomes](../2026-12-31-measure-search-outcomes/proposal.md)、[E3 #84 enable-localized-catalog-links](../2026-12-31-enable-localized-catalog-links/proposal.md)、[E4 #85 publish-localized-search-metadata](../2026-12-31-publish-localized-search-metadata/proposal.md)、[E5 #86 target-market-promotions](../2026-12-31-target-market-promotions/proposal.md)、[E6 #87 segment-consenting-customers](../2026-12-31-segment-consenting-customers/proposal.md)、[E7 #88 deliver-reviewed-market-email](../2026-12-31-deliver-reviewed-market-email/proposal.md)、[F1 #89 configure-shipping-lanes](../2026-12-31-configure-shipping-lanes/proposal.md)、[F2 #90 validate-landed-cost-policies](../2026-12-31-validate-landed-cost-policies/proposal.md)、[F3 #91 track-cross-border-shipments](../2026-12-31-track-cross-border-shipments/proposal.md)、[F4 #92 manage-cross-border-returns](../2026-12-31-manage-cross-border-returns/proposal.md)、[F5 #93 reconcile-market-reporting-currencies](../2026-12-31-reconcile-market-reporting-currencies/proposal.md)、[F6 #94 analyze-market-conversion](../2026-12-31-analyze-market-conversion/proposal.md)。本项负责全部 38 个功能项集成后的跨期 E2E，含旧批次回归。

[设计与验收](design.md) · [场景](specs/market-operations-verification/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 隔离与样本

- [x] 1.1 在 `tests/e2e/batch.py` 扩展分库、端口与测试开关；验证本地 Docker、无外部配置、匿名夹具、失败退出码及清理，禁止连接生产服务。
- [x] 1.2 准备管理员、两名顾客、游客、双语书架两规格、同币旧单、两市场两币、手动与自动率、目标区禁售项、线路、税费、活动券和退订者。按下列顺序跑成功及失败分支，逐段比对浏览器、API、隔离库、测试流水与报表。 用断言检查两市场的价格差、同市场双币、已审政策、旧单基准和两个独立会话，不符合则中止。
- [x] 1.3 接入可控时钟、汇率、AI、物流、隔离邮件箱与支付替身，注入超时和乱序并验证调用记录及零真实外发。将启动步骤和用例名记入验收记录。

## 2. 双语运营与检索

- [x] 2.1 编写并登记 `market_locale` 浏览器 E2E：在 /admin/products 为同一书架录入双语分类、规格和别名，配置首页热搜后在两语首页点击并搜索，选择白色加购，撤下一条译文。先故意破坏关键夹具，确认业务断言能失败，再恢复样本。
- [x] 2.2 实际运行 `python3 tests/e2e/batch.py --only market_locale`，覆盖两语、两市场、桌面与移动；核对搜索结果唯一 ID、SKU 与数量；中英文提示变化，缺译只回退内容，市场与币种保持不变。附运行命令、退出码、匿名标识、预期与实际差异及重跑结论。

## 3. 定价与锁价

- [x] 3.1 编写并登记 `market_price` 浏览器 E2E：从 /admin/settings 配置两市场和线路，给 USD 100 书架设 CNY 699，撤价并依次模拟 7.20、汇率缺失、自动失败、手工接管；游客加购后登录，改价重交 /checkout。先故意破坏关键夹具，确认业务断言能失败，再恢复样本。
- [x] 3.2 实际运行 `python3 tests/e2e/batch.py --only market_price`，覆盖两语、两市场、桌面与移动；对比 699、720、不可报价与 JPY 整数；禁售行仍可恢复，旧报价零占用，双标签和重复通知只产生一单一次占用。附运行命令、退出码、匿名标识、预期与实际差异及重跑结论。

## 4. 装修与授权

- [x] 4.1 编写并登记 `market_admin` 浏览器 E2E：从 /admin/dashboard 分角色进入商品导入，重复 SKU 修正后重跑，预留跨预警线；在 /admin/home-config 排六类模块并对两市场模拟定时生效、撤回和恢复。先故意破坏关键夹具，确认业务断言能失败，再恢复样本。
- [x] 4.2 实际运行 `python3 tests/e2e/batch.py --only market_admin`，覆盖两语、两市场、桌面与移动；核对双端预览和正式页顺序、库存及审计版本；越权 API 无业务写入，访客不见草稿，非目标市场不变。附运行命令、退出码、匿名标识、预期与实际差异及重跑结论。

## 5. 生成与审核

- [x] 5.1 编写并登记 `market_translation` 浏览器 E2E：在后台翻译中心扫描四个字段，模拟生成超时和变量丢失，仅补失败项；更改原文后批审并恢复，检查商品、搜索和服务政策。先故意破坏关键夹具，确认业务断言能失败，再恢复样本。
- [x] 5.2 实际运行 `python3 tests/e2e/batch.py --only market_translation`，覆盖两语、两市场、桌面与移动；核对初始 2/4、人工稿保护、过期稿拦截及恢复后的覆盖率；未经审批政策和坏变量不公开，顾客访问不调用模型。附运行命令、退出码、匿名标识、预期与实际差异及重跑结论。

## 6. 搜索、分享与触达

- [x] 6.1 编写并登记 `market_growth` 浏览器 E2E：分享 /en-US/products 下的商品并查 /sitemap.xml 和旧 ID；触发联想、无结果、拒绝统计；从 /deals 领券并发争最后名额；/admin/email 预览后退订并模拟超时。先故意破坏关键夹具，确认业务断言能失败，再恢复样本。
- [x] 6.2 实际运行 `python3 tests/e2e/batch.py --only market_growth`，覆盖两语、两市场、桌面与移动；比对首屏与规范链接、无效路径 404、三次有效提交一次零结果；拒绝统计不入榜，券只占一次，退订者零投递，成功件不重发。附运行命令、退出码、匿名标识、预期与实际差异及重跑结论。

## 7. 配送、售后与核账

- [x] 7.1 编写并登记 `market_fulfillment` 浏览器 E2E：在 /checkout 对比两条线路、零税与缺配置，测试支付及回跳；/admin/orders 发货并重放乱序物流，从 /account/orders/[id] 退一件后退清，再查 /admin/analytics。先故意破坏关键夹具，确认业务断言能失败，再恢复样本。
- [x] 7.2 实际运行 `python3 tests/e2e/batch.py --only market_fulfillment`，覆盖两语、两市场、桌面与移动；核对报价各分项、包裹终态、退款上限、原币净收、折算覆盖和漏斗；拒绝与换货不产生退款，缺历史率和旧单单列。附运行命令、退出码、匿名标识、预期与实际差异及重跑结论。

## 8. 同市场只换币

- [x] 8.1 编写并登记 `market_currency` 浏览器 E2E：在同一市场固定语言、地址与 SKU，持原币固定额券从 /cart 只改备选币，先取消再确认，重报支付后停用备选币；分别尝试新建单与原单退款。先故意破坏关键夹具，确认业务断言能失败，再恢复样本。
- [x] 8.2 实际运行 `python3 tests/e2e/batch.py --only market_currency`，覆盖两语、两市场、桌面与移动；核对取消零写入、券重验和同币总计；旧报价建单失败，原单收款、回调、部分退至退清及原币报表均为备选币。附运行命令、退出码、匿名标识、预期与实际差异及重跑结论。

## 9. 不中断的六期交易旅程

- [x] 9.1 编写并登记 `market_journey` 浏览器 E2E：以同一顾客和同一书架从后台发布审核稿、投放装修及活动，经分享搜索、游客加购、登录合并、换币重报、付款回跳、发货、退件到退清和报表下钻，中途不重置数据库或用预置订单替代前一步输出。先故意破坏关键夹具，确认业务断言能失败，再恢复样本。
- [x] 9.2 实际运行 `python3 tests/e2e/batch.py --only market_journey`，覆盖两语、两市场、桌面与移动；按商品及规格 ID、报价、订单、支付操作、运单、退款流水逐段关联；重复提交不增加订单、预留、核销或退款次数，退清后该单原币净收为零，历史单未被改写。附运行命令、退出码、匿名标识、预期与实际差异及重跑结论。

## 10. 集成复验与证据

- [x] 10.1 编写并实际执行新库、带旧数据的升级、重复补录、备份恢复用例；核对迁移历史、无规格购物车唯一索引、原文、库存、原币账及旧链接，保留前后差异，不能以结构推送代替迁移。
- [x] 10.2 实际运行 `python3 tests/e2e/batch.py` 与 `python3 tests/e2e/batch.py --early-paid`，核对新旧用例全部被调度、两种回跳顺序、构建及分库 Jest 结果和容器清理。补跑 `pnpm lint:check`、`pnpm type-check` 和 `node scripts/check-storefront-i18n.cjs`，逐项记录退出码。
- [x] 10.3 在本 Change 的 `evidence.md` 写明集成 SHA、38 项版本、样本、统计口径、执行矩阵和复跑步骤；每个失败标注所属 Issue，修复后重跑对应分段与连续旅程，核对所有验收条目均有结论。
- [x] 10.4 单列 Stripe 获准测试通知、汇率源、翻译、物流、邮件与正式政策审批证据；未获授权或未运行标为阻断，核对旧 #27 未决项未被模拟结果覆盖。不真实扣款或发信。
