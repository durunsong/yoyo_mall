## C7 · 审计后台敏感操作与管理权限

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。规格依赖 [C1 #110](https://github.com/durunsong/yoyo_mall/pull/110)，实际验收还需要前 21 项中的写入入口：按总览先合 [C6 #115](https://github.com/durunsong/yoyo_mall/pull/115)、[C4 #113](https://github.com/durunsong/yoyo_mall/pull/113)、[B8 #109](https://github.com/durunsong/yoyo_mall/pull/109) 及各自前置。整合基线 `3fb8082f60e6f2335def771091dc2f29b67b9f57`，保留市场可售过滤和首页预览上下文。跨项复测归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 代理与会话按当前角色复核，登录声明只作上限。`/admin/users` 和 `/api/admin/audit` 限管理员，按对象或操作者合并最近 100 条记录。投影原有订单动作、退款账本，不收录用户正文、收件人、地址、支付详情和凭据。未登录无操作者不写记录；缺失安全对象标识时按资源记拒绝。
- 语言、翻译、搜索、定价、装修、批量维护、角色、订单与售后接入同事务角色锁及受控摘要，失败与拒绝独立留痕。退款先登记业务键再请求渠道，超时沿用原键对账。管理员取消、发货重试、订单邮件重试先审计领取动作；自动超时和无人调度仍走原业务记录。增量迁移 `20261230002200_admin_audit` 无补录，隔离库 818a761207b4 试迁移回滚、重放和两次读取均确认新表为空，旧商品 USD 12、库存 7、预留 3 不变。部署须先迁移，恢复应用不删记录，不回滚渠道结果。
- 红灯：撤权后旧会话仍可写汇率，审计失败仍发退款、仍能取消。`tests/e2e/admin-audit.cjs` 从本机注册登录及后台菜单、直达 API 验证：两管理员中一人撤权，汇率、发布首页、导出和退款均 403；成功日志受约束时角色与汇率回滚，恢复后重放只有一个版本；390/1280 中英键盘检索，对照旧订单、退款、语言、角色与失败记录。首页和批量维护另查发布、导出和复制记录。退款集成模拟审计离线期间收到迟到回执，恢复后不重复退款。修正旧多币种退款样本只模拟会话而无实际管理员、菜单键盘测试早于加载的问题。
- 用户明确免用 engineering-standards，无外部案例路径或 SHA。按仓库规范和安装版 Next 16.3.3 Route Handlers、Authentication、Proxy、Server and Client Components。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome；未操作生产、真实支付或外发邮件。
- `pnpm type-check`、`pnpm lint:check`（0 错 193 警告）、`node scripts/check-storefront-i18n.cjs`（530 处）、`python3 tests/e2e/batch.py --only jest settings fulfillment refund cancellation catalog home variant support reserve locale` 退出 0。批次 a0a238178c4b 迁移对照、生产构建、315 项 Jest 及 10 组浏览器通过，隔离库已清理。
