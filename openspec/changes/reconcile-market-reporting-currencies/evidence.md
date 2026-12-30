## F5 · 市场原币账与报表折算

目标 `main`，前置 B7、B8、F4，实际验收基于 [F4 #130](https://github.com/durunsong/yoyo_mall/pull/130) `78819afc754dc121f724a0f82aa5851db6d07107`。请先合前置；整链归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/dashboard`、`/admin/analytics` 复用 CommercePanel 和 commerceReport 原币凭据，按同一 UTC 半开区间、指定时区当地事件日、订单市场 ID 及原币拆分。历史无市场单列；成功退款逐操作入账，在途不抵减。只在显式选择报表币时投影，不写交易。逐事件固定原币最小单位、直接率、版本、日期、来源与舍入；BigInt 正金额 HALF_UP 后再扣退款，缺依据保留原币，覆盖为零时折算净收为 null。JSON 使用当屏日期、流水与覆盖合计；仅供经营分析。
- `20261231003700_reporting_rates` 独立的已批准日率，管理员登记时确认依据并审计；时区、方向和日期唯一，不允许覆盖，不引用交易调价、尾数和当前汇率。历史读由不可变日率和原事件联合复现，不在 GET 中补账。旧库 90dbab39d045 试迁移回滚、重放及两读保留 USD 1200 分实收与 0 报表率。异常停用折算入口保留原币账。未代做业务批准、接外部汇率源或修改生产。
- 首测 reporting 缺失；新增洛杉矶日界与最小单位测试。`tests/e2e/market-ledger.cjs` 从两个入口实测 US 收 100，跨日成功退 20 重放一次，另在途 10 排除；DE 收 EUR 100，旧 GBP 100 缺率。仅零售率时覆盖 1/4；冻结 0.8、0.9 后 3/4，净 EUR 162；改零售率不变，事件日导出 -1800 分，切上海 USD 80。首跑旧 USD 标题与选项同名，改用精确角色定位后回归通过。
- 最终 `python3 tests/e2e/batch.py --only jest analytics refund ledger` 76a31ed916c5 退出 0，迁移、结构、生产构建、348 Jest、3 组 Chrome 通过且清理。`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（551 处）、`pnpm exec prettier --check`（报表、汇率路由及新增测试）通过。
- 用户免用 engineering-standards，无外部案例或 SHA。按仓库规则、安装版 Next 16.3.3 Route Handlers、Internationalization；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
