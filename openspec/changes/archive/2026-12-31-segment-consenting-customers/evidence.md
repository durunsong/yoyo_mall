## E6 · 维护客户分组与订阅受众

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），规格前置 C1、C7、B1；基于 [E5 #124](https://github.com/durunsong/yoyo_mall/pull/124) `86737c98cea9a8eb0604d272d36bad06b26d29ac`，先合该项和前置。活动审核与模拟投递由 [E7 #88](https://github.com/durunsong/yoyo_mall/issues/88) 承担，全链路复验归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/users` 单独维护营销标签、市场和语言。`/admin/newsletter` 保存筛选条件，按版本拒绝过时写入，预览匹配会员与去重可触达人数、最多展示 100 个授权地址。`MarketingProfile` 关联会员，不将内部标签加入面向客户的 UserProfile；不从地址、默认语言或订单通知推断偏好。`AudienceGroup` 不存收件名单，空条件拒绝。旧的无会员订阅仍可在订阅管理和导出使用。
- `audiences.ts` 核对 ACTIVE、验证时间、退订及退信状态，地址去空格、忽略大小写；冲突许可保守排除。收件人列表先求交后分页，发送前按批再次核验。审计只存授权操作和计数；不在列表返回令牌，CSV 转义，移除订阅操作和新发送日志的收件明细。已退订记录的旧验证入口不能重新激活。红灯：过滤预期 1 得 6，导出同址两次，ALL 加空数组被当作广播，修复后均通过。未真实发信。
- `20261231003100_marketing_audiences` 只增两表，无需旧数据补录。先迁移后开写，回退暂停营销发送，保留分组与订阅记录。隔离 48f93d3c74c5 旧 ACTIVE 及确认时间保留，试迁移回滚、重放和两读一致，新表为 0，旧商品库存未变。
- `tests/e2e/audiences.cjs` 从管理页键盘编辑标签后检查订阅记录不变，重复地址、仅会员、未验证、退订、退信和旧独立订阅。中英桌面与 390px，7 名会员对应 2 个合法地址，退订后 1，撤销确认或退信后 0；无权名单与导出被拒，审计无地址，发送日志零。最终 `python3 tests/e2e/batch.py --only jest settings audiences refund` 批次 0c50ba174764 退出 0，迁移结构、生产构建、336 项 Jest 和 3 组 Chrome 通过，环境已清理。`pnpm type-check`、`pnpm lint:check`（193 警告，0 错）、`node scripts/check-storefront-i18n.cjs`（536 处）、`pnpm exec prettier --check`（核心模块与测试）通过。
- 用户免用 engineering-standards，无外部案例或 SHA。按项目规则和安装版 Next 16.3.3 Route Handlers、Internationalization，Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。未接生产、实付或真实邮件；当前按现有规模内存求交，未做大名单压测，未改写历史日志。
