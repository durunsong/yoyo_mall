## B3 · 按商品和规格制定市场售价

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合入 [A1 #95](https://github.com/durunsong/yoyo_mall/pull/95)，两条前置 [A2 #96](https://github.com/durunsong/yoyo_mall/pull/96) `9e06d26ff42003ee0b3146aa244bd773a2fd4e00` 与 [B1 #102](https://github.com/durunsong/yoyo_mall/pull/102) → [B2 #103](https://github.com/durunsong/yoyo_mall/pull/103) `b50f97d60dfdc4525dab68ec6d4baae3a34dc5af` 就绪后再合本项。两线实际集成基线 `109d8774795d763b227ca0d49fe08196881f6ddc`，不含 A3–A7。并线需保留双语搜索的列表分支和市场价读取。

- `/admin/products` → 编辑商品 → 市场定价，独立设置商品或活动 SKU 售价、同币划线价和开关，展示原价与生效来源。`/api/admin/market-prices` 只允许管理员，串行化事务复核市场和单元，复合主键、版本冲突 409，完全相同的当前版本重试幂等。清空覆盖价不清除版本。
- 商品列表和详情显式传 `marketId`、`currency` 返回 `marketPrices`，按原分类和市场校验，禁售优先，再指定价、同币原价或有效换算。有效汇率每请求按币对复用，Decimal 运算，不复用父价。无参数兼容原币。结算复查同币单元价和禁售，**外币仅预览，不开放跨币建单**。全店筛选展示、购物车重算、交易锁价分别由 B5、B6、B7 接续，最终 E2E 交 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。
- `20261230001000_market_prices` 先增表再部署读写，无补录；隔离旧库迁移后初始 0 行，重复插入同键及隐藏、恢复表后仅 1 行 CNY 699，USD 100 原价、库存 8、原单 USD 100 未变。异常暂停编辑和新增报价，保留价目与原单，未变更生产或真实收付。

## 验收与复跑

- 红灯：原结算对有效汇率报 INVALID_CURRENCY、原详情无市场价；新增单元校验缺失。实现中另测出预览可能提前放行跨币结算，已保留同币门禁并实测拒绝。原生 select 改按可访问角色及名称定位，未放宽业务断言。
- `tests/e2e/market-prices.cjs`：真实管理员在商品编辑器键盘配置 USD 100 → CNY 699.00 → 清除为 720.00 → 过期无金额。父价 600，两个单元按 USD 110/120 得 792/864，独立覆盖 765/850、划线 899；同键并发 200/409、跨市场 200/200、重放无新增、禁售优先、过期不影响指定价，匿名 401、普通用户路由测试 403。分库验证同币指定价 95 参与结算，旧订单与退款回归通过。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`python3 tests/e2e/batch.py --only jest variant catalog legacy address` 退出 0，迁移与结构对照、生产构建、266 项 Jest（199 + 67 分库）、4 组浏览器通过。`pnpm type-check`、`pnpm lint:check`（0 错误、205 警告）、`node scripts/check-storefront-i18n.cjs`（527 处）、`openspec validate --all --strict`（34/34）通过。
- 用户明确免用 engineering-standards，无外部案例或 SHA。按项目规范、安装版 Next 国际化与 Route Handler 指南及以上验收执行。
