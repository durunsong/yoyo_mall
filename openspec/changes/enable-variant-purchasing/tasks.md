# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#13 打通规格选购与移动端购买操作](https://github.com/durunsong/yoyo_mall/issues/13) · `main` / B · `YO-SHOP-29a464d-11`

前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)、[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/variant-purchasing/spec.md)

## 1. 购物入口

- [x] 1.1 补自动化回归：在列表点商品图、点快加，再打开多规格详情且不选择，断言点图仅进详情，单一可确定的商品快加一次，缺必选规格不能提交。先运行并记录未满足的断言或已有保护。
- [x] 1.2 拆开卡片链接和购买按钮事件，移动端常显操作；原购买区滚出后再显示购买栏，复用同一选项状态与提交锁。重跑本组用例，核实「购物入口」断言通过。

## 2. 规格贯穿

- [x] 2.1 补自动化回归：选择同商品不同价格的两个规格分别加购并下单，断言两行独立且显示和拣货信息分别匹配所选规格。先运行并记录未满足的断言或已有保护。
- [x] 2.2 扩展 getProductDetail 返回有效 ProductVariant、属性与库存；贯通共享 client、购物车和建单的 variantId，按 #3 计价、#7 预留并写 productSnapshot。重跑本组用例，核实「规格贯穿」断言通过。

## 3. 失效与展示恢复

- [x] 3.1 补自动化回归：切到后台再回来，已选规格期间售罄或停用，另有缺图商品，断言暂停期间不轮询，恢复时刷新并提示重选；缺图有替代，键盘可操作缩略图。先运行并记录未满足的断言或已有保护。
- [x] 3.2 按页面可见性控制库存刷新，提交时服务端复核归属和可售性；主图使用适配尺寸，展示已有材质、尺寸与适用信息而不推测。重跑本组用例，核实「失效与展示恢复」断言通过。

## 4. 集成验证

- [x] 4.1 扩展商品查询、cart/client、加购和建单路由用例，390px 触控与桌面键盘实测中英文购买栏、缩略图、后台标签页及快照。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 执行证据

- `main` bd920c7 + [#11 报价](https://github.com/durunsong/yoyo_mall/pull/36) + [#12 游客车](https://github.com/durunsong/yoyo_mall/issues/12) 集成 `d2e5c6a819d0c4c167c9918dfd5732c4e89bb90f`。`cart.integration`、`quote.integration` 先复现未选规格仍返回 200 和 QUOTE_REQUIRED，修复后两套 11/11 通过。可空 imageId 只取同商品图片，历史未关联回退首图/文字，订单行冻结 SKU、图、价格和实际重量；不推测规格图对应关系。只在隔离库执行迁移，Prisma diff 无差异。
- Node 22.23.2、pnpm 9.15.9、PostgreSQL 18.1，`pnpm exec jest --runInBand --silent` 按 address/cart/currency/reserve/quote 分库 98+6+6+6+5 通过。`pnpm type-check`、`pnpm build`、`pnpm exec prisma validate`、双语 509 处与缺键故障注入通过；ESLint 0 错误、275 警告。
- 本地 Chrome 生产构建 `tests/e2e/{variant-selection,guest-cart,cart-sync,storefront-home,storefront-localization,shipping,reservations}.cjs` 全部通过。英文桌面键盘从图进详情、未选禁止提交、缩略图切换、两规格 40 和 60 分行，核对购物车、订单快照、预留各 1 和管理员拣货 SKU。中文 390px 触控实测滚出后显示购买栏。首轮跳滚未触发 IntersectionObserver，改为按实际位置判断；浏览器注入可见性变化，31 秒隐藏期间无轮询，停用后恢复重新选择。缺图商品和普通快加由 guest-cart 覆盖。可见性事件为模拟，不代表真机后台休眠；支付初始化模拟中断，渠道和全流程留 [#27](https://github.com/durunsong/yoyo_mall/issues/27)。
