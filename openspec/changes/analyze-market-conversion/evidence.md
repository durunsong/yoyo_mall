## F6 · 市场转化与经营异常

目标 `main`。前置 E2、E7、F5；实际验收基于 [F5 #131](https://github.com/durunsong/yoyo_mall/pull/131) `7d0c9152d0e93180b575a5b693c5188a52f58ca5`，请先合前置，整链归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/dashboard` 和 `/admin/analytics`：时间、语言、市场、币种、活动、设备、来源和商品筛选；分母为空显示 —。零结果、当前缺价、无可用线路与待审核退件回查。成交只取 F5 账务；商品筛选为包含该商品的订单全额和对应商品件数，不做无凭据的退款分摊。活动是同标签获准访问的有效活动维度，不声称广告归因。拒绝或撤回不补造行为，缺失来源单列，分析服务失败不阻断交易。
- `20261231003800_conversion_dimensions` 增量字段，历史事件不反推语言、活动和商品。隔离库 7bdc740e317f 旧事件升级、事务回滚、重放两读保留 GLOBAL/USD，新增维度为空、原商品和库存不变。异常可停采集和分析面板，保留原币报表。
- 首次 funnel 带 zh-CN 被拒 400（应 204）。修复后重复成交、退款、拒绝和撤回通过。`tests/e2e/market-conversion.cjs` 从 /deals 到搜索、选白色、加购、报价、测试收退再到双后台入口。首次测试错用大小写、等待空规格容器及写入后过早导航；改为等真实加购事件确认并逐阶段断言。US/桌面/BIRCH 购买、退款各一次，USD 50 − 10 = 40；CA 搜索零结果，无凭空转化；撤回后无行为、原账保留。中英、键盘、手机验证。未真实支付或外发。
- `python3 tests/e2e/batch.py --only jest analytics catalog refund conversion variant` 533ae4caa2fd 退出 0，迁移、结构、生产构建、348 Jest、5 组 Chrome 通过且清理。`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（551 处）、`pnpm exec prettier --check`（分析组件、服务、事件入口及新增测试）通过。
- 用户免用 engineering-standards，无外部案例或 SHA。按仓库规则、安装版 Next 16.3.3 Route Handlers、Internationalization；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
