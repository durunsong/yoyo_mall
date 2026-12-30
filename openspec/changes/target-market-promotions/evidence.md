## E5 · 按市场投放优惠券和促销活动

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），规格前置 B7、C3、D1；实际基于 [E4 #123](https://github.com/durunsong/yoyo_mall/pull/123) `0813ba13bcc64afae1f3de8093a438839043f1b3`，先合该项与前置。全链路复验归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/promotions` 按唯一券码维护双语标题、说明、标签、目标商品、市场币种、UTC 时段、名额和已有三种优惠，串行化保存时核对权限、版本、可售性和占用，沿用审计和翻译中心。预览按指定商品达到门槛、运费为零的样本只读试算；`/deals` 按已确认市场投放，展示可用原因、时间和目标链接，不将未登录访客的本地车当作已验证的账户车。
- `coupon.ts` 复用同一判定，按服务端有效商品行合计门槛与固定 / 百分比折扣，免运费取实际报价。活动区间左闭右开，旧券保留历史范围和时段语义。验券、换市场、试算、建单和支付沿用原有单券、报价版本、串行事务及 CouponRedemption，过期拒绝、修改重报、取消释放。红灯：指定商品 30、其他 100 的 10% 折扣错误返回 13 而非 3，结束时刻仍可用。单测覆盖未开始、非目标、JPY 精度及三种类型。
- `20261231003000_market_promotions` 仅增可空 JSONB。先部署迁移与新版读路径再开写；回退先关闭新活动，避免旧程序按整车计算。隔离旧库 86ba7c34cc13 回滚演练、重放及两读一致，旧 SAVE 2.00、已用 3、活动为空，商品与库存未变，无需补录。
- `tests/e2e/market-promotions.cjs` 独立 promotions 入口：后台预览不落券，重复保存拒绝、非管理员拒绝，双语活动、翻译覆盖、US 与同币 CA、从活动进商品加购、50 未达 / 100 减 5、第二券不叠加、到期拒单、重新启用要求重报；两买家争一席，只成功一单，管理员取消释放，另一买家建单并重放、模拟支付回执两次仅核销一次，关活动后原单仍为 USD 95。首次测试选中隐藏节点，按可见 article 复测 abf5de955516 通过。
- 用户免用 engineering-standards，无外部案例或 SHA。按项目规则、安装版 Next 16.3.3 Route Handlers、Internationalization；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。仅本地隔离，未操作生产、实付、外发邮件，未做大目录或高并发压测。
- 最终 `python3 tests/e2e/batch.py --only jest home cancellation recovery promotions variant` 批次 fb386c8b3c92 退出 0，迁移结构、生产构建、333 项 Jest 和 5 组 Chrome 通过，环境已清理。`pnpm type-check`、`pnpm lint:check`（193 警告，0 错）、`node scripts/check-storefront-i18n.cjs`（536 处）、`pnpm exec prettier --check`（营销、验券、翻译与测试）通过。
