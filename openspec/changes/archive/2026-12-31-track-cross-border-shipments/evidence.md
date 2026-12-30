## F3 · 跨境运单与物流进度

目标 `main`，规格依赖 F1 和 A7，实际基于 [F2 #128](https://github.com/durunsong/yoyo_mall/pull/128) `f85f9da1e8c8f1a67c4d3d28cbaa1ccaee1b0425`，请按前置顺序合并。跨期 E2E 归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 红灯：订单冻结 UPS 时仍允许其他承运商发货（200 而非 409）。现按冻结线路限定承运商，保留旧单号及旧手工发货。UPS/USPS 使用固定 HTTPS 模板与受限单号；未知承运商仅显示原值。没有采购面单、承运商 API 或自动判送达。外站请求在浏览器测试拦截，未验证外站真实查询或真实邮件。
- `/admin/orders/[id]` 复核实收、状态、地址及角色；沿用付款→订单锁序，事件关联 Shipment 和 OrderAction，服务端校验运单和事件时间。按操作号、运单/时间/阶段去重；迟到和同刻不覆盖，保留后台可核查事实。运输、延误、送达均标为人工更新；只对已应用事件写入 A7 站内消息，提交后发信，明确失败可重试。`/account/orders/[id]` 仅本人查看生效轨迹，不公开内部操作说明。
- `20261231003500_shipment_events` 仅增量。79f8a37e22e1 旧库试迁移回滚、重放及两读，OLD-1 保持 SHIPPED、0 个虚构事件，旧库存 7/3 不变。先迁移再开放写入，异常停写不倒退付款及轨迹。
- 首轮 `python3 tests/e2e/batch.py --only jest fulfillment history` b0566fd2bd2d 通过；实测管理列表备货、登记 UPS、通知失败重试、运输/延误/重复、送达提交断网后同号重试、晚到不回退、4 条通知。中英 1280/390 键盘从通知打开订单，核对时间及链接，其他买家 404/403，旧手工单可读。新增链接单测并修正格式后复跑见下。
- 用户免用 engineering-standards，无外部案例或 SHA。按仓库规则、安装版 Next 16.3.3 Route Handlers、Internationalization；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- 最终同命令 372fe29bf790 退出 0，迁移、结构、生产构建、344 Jest、2 组 Chrome 通过并清理。`pnpm type-check`、`pnpm lint:check`（193 警告、0 错）、`node scripts/check-storefront-i18n.cjs`（551 处）、`pnpm exec prettier --check`（物流动作、时间线、测试）通过。
