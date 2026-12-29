# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#11 在下单前确认含税费和配送的统一报价](https://github.com/durunsong/yoyo_mall/issues/11) · `main` / B · `YO-SHOP-29a464d-09`

**入口、数据与操作**：准备两个费率不同的测试市场、一个限重线路、免邮门槛及一张券。详情查运费 → /cart 改量 → /checkout 改地址和用券 → 确认后 POST /api/orders。

**代码边界**：src/lib/pricing.ts、src/app/{cart,(shop)/checkout}/page.tsx、src/app/api/{orders,coupons/validate}、MarketConfig、ShippingZone、商品详情配送摘要。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让顾客确认的明细和最终订单使用同一份有效报价，运费、税、关税、保险和优惠均可独立核对。

**Non-Goals:** 猜测未配置费率、保险、起征额或国家，新增跨境代理。

## Decisions

1. **报价逐项核对**：让详情摘要、购物车、结算和 POST /api/orders 共用服务端计价逻辑；扩展 calculateCheckoutTotals 纳入已配置费用，用 #3 原币精度逐项合计，免邮与关税各取自身规则。

2. **配送可用性**：接入 #4 确认地址及 #5 已同步车，按国家精确匹配 MarketConfig 及启用的 ShippingZone；复核限制、重量、门槛，不用其他国家兜底。

3. **报价失效**：为报价绑定用户、输入、版本、币种与有效期；变更后重算，在建单事务写入前复核确认版本和逐项金额，返回新报价而不是默许差额。

## Risks / Trade-offs

沿用固定费率会掩盖缺配置 → 先用测试市场对比逐项金额再启用，规则不明阻断相应新建单，保留原单查付及原币金额；不降级为旧预估直接扣款。

## Verification

扩展 pricing 和券校验、建单路由测试，隔离库对照两个市场的重量临界点、门槛、折扣、原币精度和失败前后的预留。

验收依据（[#11](https://github.com/durunsong/yoyo_mall/issues/11)）：

- **AC1** 用测试规则复现小计 100、税 8、关税 5、保险 1、运费 0，最终确认与订单均 114；免邮门槛单独变化不影响关税。
- **AC2** 报价过期或价格改变先展示差额并重新确认；无线路、超重或未知市场阻断建单，不能借其他国家规则。
- **AC3** 保留既有订单金额与币种；自动测试逐项合计、临界重量、折扣和精度，失败不提前预留库存。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

## 实现契约

- 详情和购物车通过 `GET/POST /api/orders/estimate` 按目的地预估，未选目的地不承诺费用；无地址的券验证只显示商品折扣，免运折扣以有线路的报价为准。正式 `POST /api/orders` 只接受已登录本人购物车中的完整商品、规格、数量与收货确认；忽略传入价格，服务端读原币单价。购物车不一致返回 `409 CART_CHANGED`，无效市场、缺配置、限重、分类限制、无效优惠券及不合币种精度返回 400。
- 无 `quoteId` 返回 `409 QUOTE_REQUIRED`；过期或不符返回 `409 QUOTE_CHANGED`，两者返回 `quote`，含新 id、expiresAt、prices、delivery、currency、subtotal、shipping、tax、duty、insurance、discount、total。前端展示新旧合计和费用；新确认才允许建单。用户仅保留一份有效报价，摘要版本 1 绑定规范化表单、用户、权威行价、市场/线路/券版本和逐项金额；不复制明文地址。Serializable 事务中重算、消费有效报价、存地址和订单及预留，失败一起回滚。响应丢失复用订单由 [#17](https://github.com/durunsong/yoyo_mall/issues/17) 承担。
- `market_configs` 新增可空 `insuranceRate`、`dutyThreshold`、`quoteTtlSeconds`，不填生产默认值。税率、关税率、保险费率、正有效秒数、线路基础运费与正关税率对应的起征额必须明确配置；有限重或按重量收费时需要重量。保留现有配送优先级、免邮达标与关税超过门槛才收的边界。小计为申报基数，按原币逐项处理，小数日元拒绝。发布前需确认市场实际配置并执行迁移；异常时停新建单，保留已有订单查付和附加表，不回算历史金额。

## 存量库可用性与上线核对

- 公开估价和地址簿共用 `checkoutDestinations`，只返回允许配送、支持币种、费率与有效期齐备且至少一个启用线路具备有效价格的市场。显式零费率有效，空值不等于零。具体订单仍按原优先级选择满足重量的线路，检查该线路，不因配置错误另选高价线路。
- 缺表或缺列时，估价、用券、批次合并和建单返回不可缓存的 503 `CHECKOUT_PAUSED`；事务失败后再返回，不重试写入。地址簿独立读取，暂停新单不改变既有订单的恢复入口。没有可用市场时目的地为空。商品、购物车和结算可重试，不能把缺失费用当作免收。
- 在无 dotenv 的独立检出中，先由操作人核对目标项目和分支，再经受控进程环境注入仅商城库的 `YOYO_DATABASE_URL`，运行 `pnpm db:preflight`。使用直连、TLS（`sslmode=require`）、public 和只读权限；本机仅接受回环隔离测试库。不读取默认连接，不打印连接、SQL 或业务行。检查 Prisma 迁移状态、文件摘要、模型差异（仅排除隔离回归已知保留对象）、购物车重复组和有效部分唯一索引。结构完整后才统计可报价市场。退出码 0 表示这两项检查通过，1 表示未就绪，2 表示目标或执行异常；均不能证明支付渠道可用。
- 预检不得自动执行差异脚本。差异需按 [历史迁移前置](../track-order-line-reservations/design.md) 审核、核实备份与回退。生产匿名 GET 检查区分暂停、空市场和有候选目的地，500 或不合约响应失败；商品检查通过不等于允许交易。跨项验收仍由 #27 负责。
