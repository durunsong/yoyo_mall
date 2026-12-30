## A7 · 贯通购物与订单消息语言

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），依次合入 [A1 #95](https://github.com/durunsong/yoyo_mall/pull/95)、[A2 #96](https://github.com/durunsong/yoyo_mall/pull/96) 后合本项。实际联调基线 A2 `9e06d26ff42003ee0b3146aa244bd773a2fd4e00`，非 A3–A6 集成版；并线核对索引、目录翻译和 Prisma。

- 游客与账户购物车、心愿单按当前语言刷新。合并仍核对身份、规格、数量、库存、价格和币种，不因译名变化重复确认。建单先核价，再在原事务内保存交易语言、商品和规格快照；旧单兼容字符串、缺失及异常属性。地址、SKU、评论、实收和订单号不翻译。
- `/account/settings` 选择接收语言或跟随订单。新支付、发货、退款按收件人明确选择 → 交易语言 → 已发布默认项冻结文案。原业务事务按支付、包裹或退款操作 ID 各写一次站内信；邮件仅提交后发送。管理订单可重试待发或失败邮件，原键和文案不变，不重放业务。发货沿用原锁。发送结果不确定而停留 SENDING 时人工核对，不盲目重发。后台管理员自身的提醒偏好不是顾客选择。
- `20261230000700_order_messages` 只增加四个可空列，须先迁移再切应用。独立 PostgreSQL 旧数据重放、隐藏/恢复新增列：USD 40、原地址、DE-02、快照、已读状态不变，旧列不推断语言，无补发，新偏好恢复可读。回退时暂停新写入，保留事件与列并核对待发状态。未操作生产、真实扣款或外发邮件。

## 验收与复跑

- 红灯：切语仍为原商品名；建单无交易语言且快照原文；历史变体取了新名；支付、退款缺消息，发货双语混排；偏好 PATCH 405。加入旧属性坏数据分支。补齐测试中的语言 hook，并将失效的 aria-busy 断言改为基线 LoadingRegion 实有的加载状态及无结算链接，双标签延迟写入复测通过。
- `guest`、`variant`：游客选 Ocean 切中英再登录合并，心愿单随语言、换号为空。英文下单 Writing desk 后改译名、选择中文接收，英文管理入口发货并退款，390px 键盘从站内信回到原单。USD 140−40=100，退款 20+20+60，支付/发货各一条、退款三条，失败重试无新增。完整浏览器链用具备管理权限的测试买家，另以独立员工与买家身份在集成测试核对收件人、停用回退、并发重试和跨单拒绝。交 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 复用。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`python3 tests/e2e/batch.py --only jest guest history fulfillment variant refund settings cart legacy` 退出 0，迁移及结构对照、生产构建、251 项分库 Jest 和 8 组浏览器通过。`pnpm type-check`、`pnpm lint:check`（0 错误、206 警告）、`node scripts/check-storefront-i18n.cjs`（527 处）、`openspec validate --all --strict`（32/32）通过。
- 按用户要求不使用 engineering-standards，无外部案例或 SHA。依据项目规范、安装版 Next 国际化、Route Handler、cookies 指南和上述验证。
