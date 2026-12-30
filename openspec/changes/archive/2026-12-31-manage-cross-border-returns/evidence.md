## F4 · 订单行退换与原币退款

目标 `main`，依赖 F3、F2 和 C7。实际基于 [F3 #129](https://github.com/durunsong/yoyo_mall/pull/129) `a0925c65e5b256ec1e5720c6d6dd24f8d5a528cd`，先合前置；整链归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 订单详情缺少申请记录、关联退款未被识别的失败用例已转绿。`/returns` → `/account/orders/[id]`：已送达、本人、当前语言已发布且有审批依据才开启自助申请，冻结政策与订单行；旧联系文案不视为自助授权，缺依据转 `/contact`。订单锁串行扣减剩余可申请量，原编号重试只认一致请求。`/admin/orders/[id]` 核准/拒绝、登记已收退件和独立库存处置；原操作、审核说明、通知/邮件重试均留痕，不自动入库、退券、补单或退款。
- 原退款表新增可空 returnId，订单独立退款保留。仅同订单已收退货可关联，换货或拒绝不得关联。付款锁内按原币实收复核成功及在途，未明件先按原编号只查，禁止另开余额退款。`20261231003600_order_returns` 增量，f23ffe2804dc 试迁移、回滚及重放两读，旧订单行 1 × 12.00、0 申请、库存 7/3 不变；先迁移再放开写入，异常停新申请，保留原账核对。未制定期限、手续费或替换单政策。
- `tests/e2e/order-returns.cjs` 390px 申请两件退一，拒绝后再申请换货，七次处理记录，库存和订单数不变。真实前后台页面，退款 HTTP 由浏览器测试接至原 requestRefund + 隔离 Stripe 替身，模拟超时、按号查询、重放回执、改变零售汇率，再退 USD 20 + 80，剩余 0。分库 Jest 另测真实退款路由与通知；未运行外部支付、邮件及生产审批。
- `python3 tests/e2e/batch.py --only jest fulfillment refund history returns` b461de1f48a4 退出 0，迁移、结构、生产构建、346 Jest、4 组浏览器通过并清理。`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（551 处）、`pnpm exec prettier --check`（退换、退款表单、测试）通过。
- 用户免用 engineering-standards，无外部案例或 SHA。按仓库规则、安装版 Next 16.3.3 Route Handlers、Internationalization；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
