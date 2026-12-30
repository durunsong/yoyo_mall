## B2 · 维护可追溯的手动汇率与舍入

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合入 [A1 #95](https://github.com/durunsong/yoyo_mall/pull/95) → [B1 #102](https://github.com/durunsong/yoyo_mall/pull/102) → 本项。实际联调基线 B1 `f81ca3937e10fbb16aaa2a8790edaedbb4ad9c44`，未包含 A2–A7；并线核对设置页、目录测试入口、Prisma 和索引。

- `/admin/settings` 手动汇率 → `/api/admin/exchange-rates`，管理员明确指定方向、来源、起止时间和舍入方式，按无序币对的版本号串行化写入，唯一键兜底。同一操作者相同业务版本和内容重试返回原版本，冲突 409；恢复以所选历史策略及新时间窗追加版本，旧记录不改。生效区间左闭右开，以已开始的最高版本为准，失效不回用更早版本。未自动配置真实汇率。
- `convertCurrencyAmount` 改为交易专用结构化结果，核对现有调用点无旧数值消费者。Decimal 换算 → 百分比调价 → 按渠道精度执行所选舍入 → 可选向上补齐两位尾数。JPY 零位；仅无调价及尾数时允许明确批准的逆向除法。缺来源、过期、缺率、相反方向冲突、精度或金额非法均拒绝。同币恒等；旧 `CurrencyRate` 与历史报表读取独立。未改变支付渠道最小单位，未让新策略自动替换现有结算；B3 消费定价依据，B7 锁价，B8 接外部源。
- `20261230000900_rate_versions` 只增加新表，须先迁移。隔离旧库升级、隐藏并恢复新表：旧 9.8 不升为交易汇率、旧 USD 100 订单不变，恢复一条策略，无补录。回退先暂停策略写入和依赖的新报价，保留历史；不倒退支付、退款或报表。无生产变更、外部汇率请求或真实收付。

## 验收与复跑

- 红灯：旧函数只给出数字 720 或拿未经授权的历史率换算，8 个断言失败；新模型生成前构建未通过，生成后管理接口 404。对绕开编辑器的冲突方向、空来源补红灯 2 项并修正。一次原目录筛选在页面交互就绪前提交成 `inStock=on` 超时，未放宽断言，隔离重跑通过。
- `catalog` → `tests/e2e/rates.cjs`：两名独立管理员，真实设置页键盘发布 7.20，USD 100 → CNY 720.00，逆向 USD 100.00。并发仅一人写入，另一人 409，成功请求重放不增行；390px 恢复 v1 生成 v3，过期版本不再报价。JPY 150.5 → 151，方向冲突和非法精度拒绝，匿名 401；共 5 行策略，旧汇率、USD 100 原单全字段不变并回读详情。交 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 复用。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`python3 tests/e2e/batch.py --only jest catalog legacy address` 退出 0，迁移、结构对照、生产构建、261 项 Jest（196 + 65 分库）、3 组浏览器通过。`pnpm type-check`、`pnpm lint:check`（0 错误、206 警告）、`node scripts/check-storefront-i18n.cjs`（527 处）、`openspec validate --all --strict`（32/32）通过。
- 用户明确免用 engineering-standards，无外部案例或 SHA。依据项目规范、安装版 Next 国际化与 Route Handler 指南及上述检查。
