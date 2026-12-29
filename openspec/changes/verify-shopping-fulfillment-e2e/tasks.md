# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#27 验收购物到退款全链路 E2E](https://github.com/durunsong/yoyo_mall/issues/27) · `main` / G · `YO-SHOP-29a464d-25`

前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#4 snapshot-order-shipping-address](../snapshot-order-shipping-address/proposal.md)、[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)、[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)、[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)、[#8 publish-configured-storefront-home](../publish-configured-storefront-home/proposal.md)、[#9 publish-store-service-information](../publish-store-service-information/proposal.md)、[#10 stabilize-account-settings-rendering](../archive/2026-12-29-stabilize-account-settings-rendering/proposal.md)、[#11 confirm-checkout-quote](../confirm-checkout-quote/proposal.md)、[#12 merge-guest-cart-on-login](../merge-guest-cart-on-login/proposal.md)、[#13 enable-variant-purchasing](../enable-variant-purchasing/proposal.md)、[#14 improve-catalog-discovery](../improve-catalog-discovery/proposal.md)、[#15 unify-published-product-reviews](../unify-published-product-reviews/proposal.md)、[#16 align-product-search-indexing](../align-product-search-indexing/proposal.md)、[#17 deduplicate-checkout-attempts](../deduplicate-checkout-attempts/proposal.md)、[#18 reserve-coupon-redemptions](../reserve-coupon-redemptions/proposal.md)、[#19 complete-order-history](../complete-order-history/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)、[#21 reconcile-refund-operations](../reconcile-refund-operations/proposal.md)、[#22 recover-checkout-payment-results](../recover-checkout-payment-results/proposal.md)、[#23 release-cancelled-order-reservations](../release-cancelled-order-reservations/proposal.md)、[#24 enforce-order-fulfillment-actions](../enforce-order-fulfillment-actions/proposal.md)、[#25 reconcile-commerce-analytics](../reconcile-commerce-analytics/proposal.md)、[#26 track-shopping-funnel](../track-shopping-funnel/proposal.md)。本项负责全部跨项 E2E，须在 #3–#26 均完成后给出结论。

[验收清单](design.md#verification) · [场景](specs/shopping-fulfillment-verification/spec.md)

## 1. 隔离环境与可重跑数据

- [x] 1.1 对照批次索引核实 #3–#26 均已集成，逐项收集单项测试证据、实际测试分支和提交号；缺项列为阻断，不以规划完成替代实现。
- [x] 1.2 实现仅面向隔离数据库的夹具和按运行批次清理步骤。准备两账户、运营人员、地址 A/B、两市场和运区、普通/预售/不跟踪 SKU、多规格、限额券、无评价商品、旧订单；重复准备和清理两轮，验证运行间无残留且不影响外部数据。
- [x] 1.3 复用 Jest 和可用的隔离浏览器能力，建立可执行入口、支付替身、可控时钟、通知与事件接收器。写明准备、运行和清理命令，实跑最小浏览器用例验证命令可复现；禁止连接生产、真实扣款或发送真实邮件，缺工具先记录阻断。

## 2. 店面到确认报价（#3–#6、#8–#16、#18）

- [x] 2.1 编写并运行中英文、桌面与手机（含 390×844）的真实页面用例：运营在 `/admin/home-config` 发布主图和精选，顾客经 `/en-US`、`/zh-CN` 搜 SKU、切分类、筛选、返回详情、键盘选规格。断言发布、价格、分享目标、语言和政策入口一致；下架、无数据和超时分别验证隐藏、空态与重试。
- [x] 2.2 编写并运行游客加购、刷新、取消登录、再登录合并和断网重发；检查 `/cart` 两规格独立、同规格仅累加一次、切换账户和 `/account/settings` 不串数据，慢网未就绪不能结算。
- [x] 2.3 编写并运行改量用券、选择地址、变更线路、确认报价和 `POST /api/orders`。用独立无折扣样例核对 100 + 8 + 5 + 1 + 0 = 114；另一组校验折扣。检查改价、缺货、失效券、超重均无错误建单或残留预留；修改地址簿后前后台仍显示原快照。

## 3. 建单、收款、取消与恢复（#3–#7、#11、#17–#20、#22–#23）

- [x] 3.1 编写并实跑同报价双击、双标签、响应丢失和支付初始化落库失败恢复；逐单断言一张订单、一个有效意图、一次本地登记和持有。用两账户分别竞争最后一件和最后一张券，检查失败方无残留。
- [x] 3.2 编写并运行首次拒付后成功、处理中、确认与通知并发、签名通知重放、乱序、事务回滚和异币金额不符。对比真实接口、订单、支付、库存及券；普通行仅提交一次，预售与不跟踪行不误扣，成功不回退。
- [x] 3.3 在浏览器编写并运行直接支付、通知早于或晚于 `/checkout/success`、刷新、断网和重新登录。确认真实收款前不报成功，空车不带离结果页；旧单 A 从 `/account/orders` 补付保留新 B，普通购买期间新增同 SKU 数量也保留。
- [x] 3.4 编写并运行后台取消与收款竞态、拨动时钟到期和超时重跑、渠道已取消但写库失败。断言只对确定未付单释放一次，处理中及未知归属保持待核对，迟到收款可追溯，统计与恢复一致。

## 4. 履约到对账（#4、#9、#15、#19–#26）

- [x] 4.1 编写并运行 `/admin/orders/[id]` 登记发货、重复登记、通知失败重试与顾客查物流；检查未付或缺字段被拒、仅一运单、售后可联系。用已送达夹具从订单行首评，核对公开计数、均分和重试去重。
- [x] 4.2 编写并实跑独立 USD 100 样例：两次各退 20，重试第一笔后已退 40、可退 60，再退清。注入并发超额、在途、明确失败、响应丢失和通知逆序，按业务号核对渠道 ID、剩余、终态和不重复入账。
- [x] 4.3 编写并实跑 `/admin/analytics` 与 `/admin/dashboard` 对账：独立区间 USD 100 实收、成功退 20、在途 10 应净收 80，另一币种 50 单列。验证跨期归属；检查一次购买、两笔部分退款分别去重，拒绝统计仍能付款，事件无敏感信息。

## 5. 渠道实测与交接证据

- [ ] 5.1 单独在获准的 Stripe 测试环境实跑创建、确认、返回、真实测试通知与退款，核实 USD 12.99 → 1299、JPY 500 → 500 及库内原币结果。分别记录替身与渠道证据；缺环境、测试能力或授权则标阻断，禁止用模拟结果替代。
- [x] 5.2 实际运行 `pnpm type-check`、`pnpm exec eslint src --no-fix`、`pnpm exec jest --runInBand`、`pnpm build` 和 1.3 已验证的浏览器命令。记录每条命令退出码、失败场景及修复后复跑结果，检查只读 lint 未改源码。
- [x] 5.3 按 AC1–AC4 汇总各场景前置数据、语言与设备、操作、预期、实际、脱敏证据和未验原因；执行清理并复核记录。缺正式政策确认、渠道或必要环境时明确标注对应阻断，不关闭总览。

## 实跑依据

见[分支、环境、复跑命令与 AC1–AC4 证据](evidence.md)。两轮分别早、晚于回跳收款。5.1 缺获准渠道，#9 缺正式政策与联系渠道审批；不将本地通过视为发布批准。
