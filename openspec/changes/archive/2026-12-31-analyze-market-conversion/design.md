# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#94 分析市场转化商品和经营异常](https://github.com/durunsong/yoyo_mall/issues/94) · `main` · F6（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F6`

## Context

已有曝光到支付退款事件和原币汇总，需按市场、语言与来源定位商品表现、搜索损失和转化异常。见[提案](proposal.md)及[行为契约](specs/market-performance-analysis/spec.md)。

- 入口与影响面：/admin/dashboard、/admin/analytics、/api/shopping-events、src/lib/server/{funnel,commerce-report}.ts、ShoppingEvent。
- 直接前置：[E2 #83 measure-search-outcomes](../2026-12-31-measure-search-outcomes/proposal.md)、[E7 #88 deliver-reviewed-market-email](../2026-12-31-deliver-reviewed-market-email/proposal.md)、[F5 #93 reconcile-market-reporting-currencies](../2026-12-31-reconcile-market-reporting-currencies/proposal.md)。
- 已合入的复用基线：[reconcile-commerce-analytics](../../reconcile-commerce-analytics/proposal.md)（[#25](https://github.com/durunsong/yoyo_mall/issues/25)）、[track-shopping-funnel](../../track-shopping-funnel/proposal.md)（[#26](https://github.com/durunsong/yoyo_mall/issues/26)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 市场漏斗、异常与下钻。扩展语言及来源维度，联动市场、商品、设备、活动、时间与币种筛选。说明各指标事件、去重键和分母；展示缺价、无可配送线路、零结果和待处理售后等可追溯异常并可跳转。

**Non-Goals:** 不做广告归因，不把访问量当订单；遵守现有跟踪开关和拒绝偏好。缺失维度单列，访问统计不作为资金凭证。

## Decisions

1. 沿用 ShoppingEvent 及已核实成交事实，按事件、去重键和分母定义各阶段，显式保留缺失维度。
2. 共用筛选条件串联漏斗、商品、搜索、活动及异常明细；金额引用 F5，缺价、无线路和待售后提供回查入口。
3. 用浏览事件反推实收会失真，因此跟踪关闭不采集，账务只取已核验流水，空分母不报虚假转化。

## Risks / Trade-offs

- [用浏览事件反推实收会失真] → 以「按商品、活动、设备等下钻异常并与原币账逐项核对」验证：商品有效销量、退款和原币金额与账务视图一致，异常入口能还原筛选项。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

增量迁移 `20261231003800_conversion_dimensions` 为行为和搜索增加可空维度及空商品集合，旧行不反推来源。先用原入口和旧数据做对照，再小范围启用新读路径。回退时停用新入口并清理对应缓存，保留原有 URL、偏好和业务记录；不能绕过可见性、报价或授权校验。

## Verification

模拟甲市场从活动搜索、选规格、加购、确认、付款到退款，乙市场仅搜索无结果；重复通知、关闭跟踪后比较仪表板和明细。

### Acceptance Criteria

1. 受控漏斗逐段与事件去重数相符，市场切换不重复归因；无样本不显示虚假转化。
2. 商品有效销量、退款和原币金额与账务视图一致，异常入口能还原筛选项。
3. 拒绝跟踪不采集，分析失败不阻断下单；无个人信息进入事件，旧维度不被猜测。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
