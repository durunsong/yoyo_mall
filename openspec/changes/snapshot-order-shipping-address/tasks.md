# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#4 保存收货信息并冻结订单地址](https://github.com/durunsong/yoyo_mall/issues/4) · `main` / A · `YO-SHOP-29a464d-02`

前置：无，可独立开始。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/order-shipping-address/spec.md)

## 1. 确认地址与默认选择

- [x] 1.1 补自动化回归：默认 A 的顾客选择 B 后修改房号和电话再提交，断言新单保留 B 的最后确认值和通知邮箱，默认仍为 A。先运行并记录未满足的断言或已有保护。
- [x] 1.2 复用地址簿查询和目的地列表，编辑即失效旧 ID 绑定；以完整表单确认而不是只比较街道，独立处理设默认意图。重跑本组用例，核实「确认地址与默认选择」断言通过。

## 2. 配送校验

- [x] 2.1 补自动化回归：缺目的地必填项、电话或邮箱无效，或选中已删除、他人或不可配送地址，断言定位错误并保留其他输入，不写订单。先运行并记录未满足的断言或已有保护。
- [x] 2.2 前端按市场显示必填项，服务端在建单事务重新校验地址归属、有效性与配送范围；禁止无依据默认 US。重跑本组用例，核实「配送校验」断言通过。

## 3. 订单地址固定

- [x] 3.1 补自动化回归：支付初始化失败后编辑 B，再次进入待付单并删除地址簿记录，断言可选择继续原单或重新确认，原单两端仍读原快照，旧单回退有来源标记。先运行并记录未满足的断言或已有保护。
- [x] 3.2 在 Order 上增加可空快照与订单同事务写入；前后台详情优先读快照，待付重试只读，重选走新确认而非覆盖原单。重跑本组用例，核实「订单地址固定」断言通过。
- [x] 3.3 在隔离库验证新增可空快照、先读后写及停写回退：旧地址缺失能说明来源，新单仍按快照读取，记录迁移和脱敏检查结果。

## 4. 集成验证

- [x] 4.1 在隔离库运行地址与建单接口、结算表单和前后台详情回归，比对地址簿默认项与订单快照，并检查旧单和跨账户读取。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 交付与验证记录

- 本项需求无硬前置；结算和建单消费者共同验证版本：先 [PR #28](https://github.com/durunsong/yoyo_mall/pull/28)，然后 [#5](https://github.com/durunsong/yoyo_mall/issues/5) `3f1949b` 和 [#7](https://github.com/durunsong/yoyo_mall/issues/7) `8edd86c`，再本项。Node 22.23.2、pnpm 9.15.9、PostgreSQL 18.1、Next 16.3.3，临时认证，本地隔离数据库，不使用真实收款。
- AC1：`YOYO_ADDRESS_TEST=1 pnpm exec jest --runInBand --silent shipping.integration` 先 4 项失败，再补 3 项失败，最终 7 项通过。选 B，编辑房号、电话及通知邮箱后清除原 ID。建单只写快照，勾选设默认才改地址簿。地址更新及删除不改变详情；管理员列表及导出没有新增收货信息，另一顾客不能查单。
- AC2：只传地址 ID 的旧建单请求现在返回 400，客户端必须提交完整确认值，旧单查询与重试不要求重填。市场按启用线路、重量上限与邮编配置过滤；没有合规证件采集流程的需要身份证件市场不开放，不收集证件。无效、已变更或失效地址均不建单。旧数据演练：在两条旧单上用 psql 执行 `20261228000300_order_shipping_snapshot/migration.sql` 后均为 NULL，先部署兼容读取再开放写入，回退保留读取和列，无推断回填。旧记录标注地址簿来源或不可用，Prisma migrate diff 无差异。
- AC3：`node tests/e2e/shipping.cjs` 使用外部测试环境提供的 Playwright + Chrome，127.0.0.1:35004、`yoyo_address_test`。真实注册/登录 → /cart → /checkout，错误电话定位且保留房号，模拟支付初始化 503，地址 API 改删 B，顾客和另一管理员在详情读取同一原快照。只读续付仍用原 ID，主动返回购物车重新确认生成另一 ID，不自动取消原单、不把旧单商品强行写回已变动的购物车。
- `pnpm build`、`pnpm type-check`、`pnpm exec eslint src --no-fix`（0 错误、289 警告）通过。`pnpm exec jest --runInBand --silent` 地址库通过 86；按各自隔离库和测试标记单跑 currency.integration、cart.integration、reservations.integration 另通过 6、3、6，共 101。更新建单确认契约后的同一构建再次运行 `node --require tsx/cjs tests/e2e/reservations.cjs`、`node tests/e2e/cart-sync.cjs` 通过。端到端整批验收仍属 #27。
