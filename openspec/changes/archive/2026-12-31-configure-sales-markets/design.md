# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#64 管理销售市场和可用币种](https://github.com/durunsong/yoyo_mall/issues/64) · `main` · B1（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B1`

## Context

后台默认货币有三个选项，MarketConfig 按国家存单币种，结算已有可配送目的地过滤；两者不能直接等同。见[提案](proposal.md)及[行为契约](specs/sales-market-eligibility/spec.md)。

- 入口与影响面：/admin/settings → 新增市场与币种管理；MarketConfig、ShippingZone、SystemSettings、src/lib/server/checkout-quote.ts::checkoutDestinations。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)。
- 已合入的复用基线：[unify-payment-currency](../../unify-payment-currency/proposal.md)（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）、[snapshot-order-shipping-address](../../snapshot-order-shipping-address/proposal.md)（[#4](https://github.com/durunsong/yoyo_mall/issues/4)）、[confirm-checkout-quote](../../confirm-checkout-quote/proposal.md)（[#11](https://github.com/durunsong/yoyo_mall/issues/11)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 市场准入与允许币种。维护店铺基础币、启用市场、默认和允许的交易币种、语言、可售商品与分类限制。沿用现有市场 ID；将旧单币市场映射为仅原币。检查支付精度、配送和计价策略后才允许交易，草稿可预览。

**Non-Goals:** 测试地区不表示批准开通；不擅改既有商品原币、政策或历史订单，未配置的组合不能仅凭前台选择开放。

## Decisions

1. 在 MarketConfig 的国家和市场 ID 上扩展交易币白名单、默认项、语言与商品范围，旧市场映射为单币。
2. 让后台发布检查与 checkoutDestinations 共享线路、支付精度、定价可用性检查；缺能力只允许草稿。
3. 把展示偏好当成开通授权会误售，因此新单始终按服务端市场及地址再验证。

## Risks / Trade-offs

- [把展示偏好当成开通授权会误售] → 以「关闭线路或市场，再以受限分类进入结算并查看旧单」验证：无可用线路、禁售分类及停用市场不能新下单；旧市场和订单详情仍可查。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

在设置中为隔离美国、另一测试市场指定不同默认币和一个备选币，停用一条线路并核对 /checkout 的地区选项。

### Acceptance Criteria

1. 重复国家、非允许默认币及不支持的交易币种拒绝发布。
2. 无可用线路、禁售分类及停用市场不能新下单；旧市场和订单详情仍可查。
3. 默认币变更不改存量价格与报表原币；未授权写入被拒，保存有变更记录。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
