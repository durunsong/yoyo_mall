## E7 · 按语言审核并发送营销邮件

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），规格前置 E6、E5、D3；基于 [E6 #125](https://github.com/durunsong/yoyo_mall/pull/125) `4ea3b1b15d8e046f4c049243c9332ed949a194da`，先合该项与前置。全链路归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/newsletter` → `/admin/email`：复用富文本与历史记录，按市场活动与分组维护、复用中英模板。预览固定内容、语言、活动与分组版本、候选上限，按语言检查 `{{title}}`、`{{code}}`、`{{currency}}`，生成受控来源的双语活动地址及个人退订链接（预览仅占位）。要求显式审核再发送，旧未审自由群发请求红灯 200，现拒绝。活动失效、版本变化、缺变量或错误语言不发。订单通知独立且不在重试队列。未引入新供应商。
- `NewsletterCampaign.release` 保存不可变模板版，`CampaignDelivery` 按活动券和规范地址摘要防重，重新求交当前许可与偏好。最多预览 500 人、每次最多 25 件，首项游标防止重复请求推进下一批。串行事务先审计、领取，提交后才投递。明确拒绝用原键和尝试次数逐件补发；超时或进程中断保持 UNKNOWN，不能按失败重试。日志按语言、状态计数，管理员可核对本地隔离邮箱回执，日志不返回明文名单和退订令牌。生产无可靠回执查询时保持待核查，需人工对账，不自动重发。后台只展示最近 100 个活动版本。
- `20261231003200_reviewed_campaigns` 增量迁移。隔离库 507aeea38169 试迁移回滚、重放两读一致，旧 SENT、12 人保留，未伪造审批或明细；先迁移后部署，回退禁用发送，保留审计和未知件。仅在本地专用数据库及测试开关同时成立时走固定回环邮箱。未触及生产、真实邮件或实付；外部供应商回执与实际吞吐未验证。
- `tests/e2e/campaign-mail.cjs` 实测 4 人预览，1 人退订，模拟已送达超时、明确失败、正常投递各 1 件。复交无重复，核对后只补失败件，最终送达 3、排除 1。复用活动再次投递不重复；验证旧版拒审、真实退订入口、活动落地、无权访问、中英与 390px 键盘。`python3 tests/e2e/batch.py --only jest support history mail audiences promotions variant` 批次 e8bf5270b0b3 339 项 Jest、6 组 Chrome 通过，含交易通知及支付回归。增加空正文拦截并修正引号后，最终 `python3 tests/e2e/batch.py --only jest mail support history` 批次 fd6c2acec212 退出 0，迁移结构、生产构建、339 项 Jest 及 3 组浏览器通过并清理。`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（536 处）、`pnpm exec prettier --check`（邮件核心、路由、测试）通过。
- 用户免用 engineering-standards，无外部案例或 SHA。按项目规则与安装版 Next 16.3.3 Route Handlers、Internationalization；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
