# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#66 按商品和规格制定市场售价](https://github.com/durunsong/yoyo_mall/issues/66) · `main` · B3（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B3`

## Context

商品有原币标价，规格有自己的价格和划线价，缺少按市场与币种覆盖的价目。见[提案](proposal.md)及[行为契约](specs/market-price-lists/spec.md)。

- 入口与影响面：/admin/products、/api/products、/api/products/[id]、Product、ProductVariant、src/lib/server/{products,variants}.ts。
- 直接前置：[B2 #65 version-manual-exchange-rates](../2026-12-31-version-manual-exchange-rates/proposal.md)、[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)。
- 已合入的复用基线：[unify-payment-currency](../../unify-payment-currency/proposal.md)（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）、[enable-variant-purchasing](../../enable-variant-purchasing/proposal.md)（[#13](https://github.com/durunsong/yoyo_mall/issues/13)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 市场价目与指定价优先级。商品及 SKU 可配置独立市场售价与划线价、销售开关和来源预览。以实际售卖单元解析：匹配的指定价优先，否则由有效汇率换算该单元基础价；同币可直接用原价。明确展示继承来源，不把父价误套不同价规格。

**Non-Goals:** 不改库存、原价或已成交金额，不自动生成促销；旧商品无价目继续原币售卖。

## Decisions

1. 以市场、交易币和实际商品或规格单元约束唯一价目，写时校验精度、划线价与角色。
2. 统一返回可售性、金额、币种、来源、版本或拒绝原因；先判禁售，再取指定价、同币原价或有效换算。
3. 父商品覆盖价套给不同价规格会误售，因此以选定单元自己的基础价与价目计算。

## Risks / Trade-offs

- [父商品覆盖价套给不同价规格会误售] → 以「依次选两种规格，提交非法划线价、精度、重复项及无权请求」验证：SKU 切换命中各自价，划线价同币且高于售价，非法精度、重复价目与越权修改失败。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

为原价 USD 100 的单品配 CNY 699、汇率 7.20，给另一商品两个 SKU 配不同价格；清除指定价后再使汇率失效。

### Acceptance Criteria

1. 单品依次为 699、720、不可报价；未配置外币不显示同数值的外币金额。
2. SKU 切换命中各自价，划线价同币且高于售价，非法精度、重复价目与越权修改失败。
3. 禁售优先于有价，修改仅影响指定市场；并发与旧库读取有回归。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
