# 打通独立站购物与履约

[GitHub 批次总览 #2](https://github.com/durunsong/yoyo_mall/issues/2) · `YO-SHOP-29a464d` · 目标分支 `main` · [审查基线 29a464d](https://github.com/durunsong/yoyo_mall/commit/29a464de2f62f061d730ef455efe76fd50f5fb3d)

让顾客在手机和桌面端看到真实商品、选对规格、按确认的价格付款，离开页面后仍能查单；让商家能核对库存、发货、退款和净收。

沿用[单品牌独立站设计](../docs/superpowers/specs/2026-08-29-independent-store-design.md)及现有 App Router、Prisma、NextAuth、Zustand、Stripe 与供应商。测试市场不代表开通市场。游客加购不等于匿名付款。不引入自动换汇、新支付渠道、广告投放或多租户；不代定品牌、税费、保险、超时阈值及退换政策。生产迁移和上线不在本批内。

## 第三步执行清单

25 个子 Issue 各对应一个 Change，无合并或拆分。点 Change ID 阅读提案，点「任务」接续实施。每项目录另含 `design.md`（含 Issue 验收原文）及 `specs/<capability>/spec.md`（可观察场景）。任务以实际验证为准；正式渠道与运营审批阻断见 [验收报告](changes/verify-shopping-fulfillment-e2e/evidence.md)。

按 **A → B → C → D → E → F → G** 推进，同阶段可并行，硬前置以表内编号为准，不必等待无关分支。A 为数据和店面基础，B 为报价与选购，C 为建单、券和查单，D 为支付与退款，E 为恢复与释放，F 为履约和统计，G 为整体验收。

| 阶段 | 子 Issue | Change ID | 直接前置 | 实施 | PR |
| --- | --- | --- | --- | --- | --- |
| A | [#3 统一结算币种和收退款金额单位](https://github.com/durunsong/yoyo_mall/issues/3) | [unify-payment-currency](changes/unify-payment-currency/proposal.md) | 无 | [任务](changes/unify-payment-currency/tasks.md) | [PR #28](https://github.com/durunsong/yoyo_mall/pull/28) |
| A | [#4 保存收货信息并冻结订单地址](https://github.com/durunsong/yoyo_mall/issues/4) | [snapshot-order-shipping-address](changes/snapshot-order-shipping-address/proposal.md) | 无 | [任务](changes/snapshot-order-shipping-address/tasks.md) | [PR #31](https://github.com/durunsong/yoyo_mall/pull/31) |
| A | [#5 保证购物车恢复与并发改量一致](https://github.com/durunsong/yoyo_mall/issues/5) | [stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md) | 无 | [任务](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/tasks.md) | [PR #30](https://github.com/durunsong/yoyo_mall/pull/30) |
| A | [#6 统一双语路由与购物文案](https://github.com/durunsong/yoyo_mall/issues/6) | [unify-storefront-localization](changes/unify-storefront-localization/proposal.md) | 无 | [任务](changes/unify-storefront-localization/tasks.md) | [PR #32](https://github.com/durunsong/yoyo_mall/pull/32) |
| A | [#7 按订单行追踪现货预留与预售](https://github.com/durunsong/yoyo_mall/issues/7) | [track-order-line-reservations](changes/track-order-line-reservations/proposal.md) | 无 | [任务](changes/track-order-line-reservations/tasks.md) | [PR #35](https://github.com/durunsong/yoyo_mall/pull/35) |
| A | [#8 让首页优先展示真实商品和运营配置](https://github.com/durunsong/yoyo_mall/issues/8) | [publish-configured-storefront-home](changes/publish-configured-storefront-home/proposal.md) | 无 | [任务](changes/publish-configured-storefront-home/tasks.md) | [PR #33](https://github.com/durunsong/yoyo_mall/pull/33) |
| A | [#9 提供可信的配送退换和联系入口](https://github.com/durunsong/yoyo_mall/issues/9) | [publish-store-service-information](changes/publish-store-service-information/proposal.md) | 无 | [任务](changes/publish-store-service-information/tasks.md) | [PR #34](https://github.com/durunsong/yoyo_mall/pull/34) |
| A | [#10 修复账户切换时的设置页渲染](https://github.com/durunsong/yoyo_mall/issues/10) | [stabilize-account-settings-rendering](changes/archive/2026-12-29-stabilize-account-settings-rendering/proposal.md) | 无 | [任务](changes/archive/2026-12-29-stabilize-account-settings-rendering/tasks.md) | [PR #29](https://github.com/durunsong/yoyo_mall/pull/29) |
| B | [#11 在下单前确认含税费和配送的统一报价](https://github.com/durunsong/yoyo_mall/issues/11) | [confirm-checkout-quote](changes/confirm-checkout-quote/proposal.md) | #3、#4、#5 | [任务](changes/confirm-checkout-quote/tasks.md) | [PR #36](https://github.com/durunsong/yoyo_mall/pull/36) |
| B | [#12 支持游客加购与登录合并](https://github.com/durunsong/yoyo_mall/issues/12) | [merge-guest-cart-on-login](changes/merge-guest-cart-on-login/proposal.md) | #5 | [任务](changes/merge-guest-cart-on-login/tasks.md) | [PR #37](https://github.com/durunsong/yoyo_mall/pull/37) |
| B | [#13 打通规格选购与移动端购买操作](https://github.com/durunsong/yoyo_mall/issues/13) | [enable-variant-purchasing](changes/enable-variant-purchasing/proposal.md) | #3、#5、#7 | [任务](changes/enable-variant-purchasing/tasks.md) | [PR #38](https://github.com/durunsong/yoyo_mall/pull/38) |
| B | [#14 按真实分类和条件找到商品](https://github.com/durunsong/yoyo_mall/issues/14) | [improve-catalog-discovery](changes/improve-catalog-discovery/proposal.md) | #6 | [任务](changes/improve-catalog-discovery/tasks.md) | [PR #39](https://github.com/durunsong/yoyo_mall/pull/39) |
| B | [#15 开放首评并统一公开评价统计](https://github.com/durunsong/yoyo_mall/issues/15) | [unify-published-product-reviews](changes/unify-published-product-reviews/proposal.md) | #6 | [任务](changes/unify-published-product-reviews/tasks.md) | [PR #40](https://github.com/durunsong/yoyo_mall/pull/40) |
| B | [#16 让商品分享和搜索索引指向有效页面](https://github.com/durunsong/yoyo_mall/issues/16) | [align-product-search-indexing](changes/align-product-search-indexing/proposal.md) | #6 | [任务](changes/align-product-search-indexing/tasks.md) | [PR #41](https://github.com/durunsong/yoyo_mall/pull/41) |
| C | [#17 让重复提交只生成一张有效订单](https://github.com/durunsong/yoyo_mall/issues/17) | [deduplicate-checkout-attempts](changes/deduplicate-checkout-attempts/proposal.md) | #7、#11 | [任务](changes/deduplicate-checkout-attempts/tasks.md) | [PR #42](https://github.com/durunsong/yoyo_mall/pull/42) |
| C | [#18 锁定优惠券名额并在变更后重新计价](https://github.com/durunsong/yoyo_mall/issues/18) | [reserve-coupon-redemptions](changes/reserve-coupon-redemptions/proposal.md) | #7、#11 | [任务](changes/reserve-coupon-redemptions/tasks.md) | [PR #43](https://github.com/durunsong/yoyo_mall/pull/43) |
| C | [#19 在账户中查全订单并核对金额](https://github.com/durunsong/yoyo_mall/issues/19) | [complete-order-history](changes/complete-order-history/proposal.md) | #3、#6 | [任务](changes/complete-order-history/tasks.md) | [PR #44](https://github.com/durunsong/yoyo_mall/pull/44) |
| D | [#20 确保支付重试和回调以落库结果为准](https://github.com/durunsong/yoyo_mall/issues/20) | [reconcile-payment-transitions](changes/reconcile-payment-transitions/proposal.md) | #17、#18 | [任务](changes/reconcile-payment-transitions/tasks.md) | [PR #45](https://github.com/durunsong/yoyo_mall/pull/45) |
| D | [#21 按独立退款操作核对部分退款与全退](https://github.com/durunsong/yoyo_mall/issues/21) | [reconcile-refund-operations](changes/reconcile-refund-operations/proposal.md) | #3、#17 | [任务](changes/reconcile-refund-operations/tasks.md) | [PR #46](https://github.com/durunsong/yoyo_mall/pull/46) |
| E | [#22 恢复支付回跳和补付并保护新购物车](https://github.com/durunsong/yoyo_mall/issues/22) | [recover-checkout-payment-results](changes/recover-checkout-payment-results/proposal.md) | #5、#19、#20 | [任务](changes/recover-checkout-payment-results/tasks.md) | [PR #47](https://github.com/durunsong/yoyo_mall/pull/47) |
| E | [#23 在取消或超时后安全释放预留](https://github.com/durunsong/yoyo_mall/issues/23) | [release-cancelled-order-reservations](changes/release-cancelled-order-reservations/proposal.md) | #7、#18、#20 | [任务](changes/release-cancelled-order-reservations/tasks.md) | [PR #48](https://github.com/durunsong/yoyo_mall/pull/48) |
| F | [#24 用可追溯的发货与售后动作替代手改状态](https://github.com/durunsong/yoyo_mall/issues/24) | [enforce-order-fulfillment-actions](changes/enforce-order-fulfillment-actions/proposal.md) | #4、#19、#21、#23 | [任务](changes/enforce-order-fulfillment-actions/tasks.md) | [PR #49](https://github.com/durunsong/yoyo_mall/pull/49) |
| F | [#25 按币种核对实收、退款与有效销量](https://github.com/durunsong/yoyo_mall/issues/25) | [reconcile-commerce-analytics](changes/reconcile-commerce-analytics/proposal.md) | #19、#20、#21 | [任务](changes/reconcile-commerce-analytics/tasks.md) | [PR #50](https://github.com/durunsong/yoyo_mall/pull/50) |
| F | [#26 记录从商品曝光到支付退款的购买漏斗](https://github.com/durunsong/yoyo_mall/issues/26) | [track-shopping-funnel](changes/track-shopping-funnel/proposal.md) | #13、#20、#21、#22 | [任务](changes/track-shopping-funnel/tasks.md) | [PR #51](https://github.com/durunsong/yoyo_mall/pull/51) |
| G | [#27 验收购物到退款全链路 E2E](https://github.com/durunsong/yoyo_mall/issues/27) | [verify-shopping-fulfillment-e2e](changes/verify-shopping-fulfillment-e2e/proposal.md) | #3–#26 全部 | [任务](changes/verify-shopping-fulfillment-e2e/tasks.md) | [PR #52](https://github.com/durunsong/yoyo_mall/pull/52) |

购物车 #5 和账户设置 #10 已验收关闭。[归档 PR #53](https://github.com/durunsong/yoyo_mall/pull/53) 和 [归档 PR #54](https://github.com/durunsong/yoyo_mall/pull/54) 已合入，见[购物车主规格](specs/cart-synchronization/spec.md)和[账户设置主规格](specs/account-settings-session/spec.md)。

## 分支合并顺序

表中直接前置是业务依赖。所有 PR 均以 `main` 为目标，部分分支已经包含前置代码。为避免重复审查，按以下子 Issue 编号依次合入，并在每次合入后核对下一个 PR 的剩余差异：

1. #3、#5、#10 已合入。#3 尚待渠道验证。后续主线为 #7 → #4 → #6；#7 及以后的分支依赖新增数据库结构，先确认目标环境迁移状态再发布。
2. #6 后分三路：#8 → #12、#11、#9。#11 和 #12 均完成后，合入 #13 → #14 → #15。
3. #15 后并行处理 #16 和 #17 → #18 → #19 → #20 → #21 → #22 → #23。
4. #23 和 #9 均完成后，合入 #24 → #25 → #26。最后核对 #10、#16、#26 和其余前置，再验收 #27。

#9 和 #27 仍为草稿，正式资料和渠道验证见[验收记录](changes/verify-shopping-fulfillment-e2e/evidence.md)。

## 共享模块和验收归属

- **#17 与 #18** 共用 `POST /api/orders` 的串行化事务。合并时保留同次尝试唯一性及券占用，验证响应丢失再发、不同用户抢最后名额、任一行失败整单回滚。
- **#20 与 #21** 共用 `/api/payments/stripe/webhook`。保留验签和两类分发，集成后验证支付与退款通知交错、迟到与重放，不能把退款累计当成增量。
- **#3–#26** 各自实现并实际执行回归。界面检查双语、手机、桌面、键盘和可恢复错误。涉及资金和预留时使用隔离库，覆盖旧数据、幂等、乱序、并发与失败补偿。异常停受影响的新写入，保留查单、通知与对账，不以代码回退冲销外部资金。
- **唯一跨项 E2E 责任项为 [#27](https://github.com/durunsong/yoyo_mall/issues/27)**。全部前置完成后，按[实跑清单](changes/verify-shopping-fulfillment-e2e/tasks.md)串联：① 首页、双语发现、规格、登录合并、用券与地址报价；② 防重建单、预留、支付重试与回跳、补付及超时；③ 运单、首评、售后、部分及全额退款、原币对账和事件去重。
- 替身结果与 Stripe 测试渠道证据分栏。未获授权、测试环境不足或缺正式运营资料时，报告对应阻断，不以样例冒充上线验收，不关闭总览。

## 重跑与交接

1. 以总览子项、追踪标识、真实入口、关联 PR 和各提案回链为准核对全部状态；查找活动与已归档 Change，复用记录并保留已有任务进度。需求验收缺口先修订对应 Issue。
2. 在仓库根执行 `openspec list --json`、`openspec status --change <change-id> --json` 与 `openspec validate --all --strict --no-interactive`。本批采用 `spec-driven`，要求 proposal、specs、design、tasks 全部完成后才交实施。
3. 实施后逐条对照设计中的 AC，记录命令、实际结果、失败原因与脱敏证据。关联 PR 时同步 GitHub 总览和上表；本索引不替代 GitHub 的执行状态。
