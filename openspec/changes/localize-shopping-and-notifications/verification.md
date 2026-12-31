## E5 购物文案与订单通知

验收代码 `e1d40a43fcdb4ae47723e77910851d2cb0c42aeb`，`main` `f46ada8fe70afed0257eddde20dce9b35d41f590`，集成 E4 `98828d9d09116ca04e69e4cfe45d25f38915218b`。按用户要求不用 engineering-standards，案例路径和版本不适用。沿用 AGENTS、Next 16.3.3 本地指南和 D2、D4、订单 outbox。Node 22.23.2 / pnpm 9.15.9 / Prisma 5.22 / Docker PostgreSQL 18.1 / Chrome + Playwright 1.61.1 / OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/i18n/notice.test.ts` 红：仅有标题仍能通过完整性检查；修后 1/1。翻译中心增加 10 个事件共 20 个字段，使用静态中英模板和变量校验；以偏好、交易、默认顺序读取有效的已审发布版；没有模板时保留阻断记录，不发信。既有消息不重算、不改支付结果。沿用 A2 购物包、真实登录、下单与售后入口，非事件型合成状态提醒仍用内置中英文回退。
- `python3 tests/e2e/batch.py --only locale guest history fulfillment refund` 通过。增加缺地址和退款断言后，先纠正未选国家时命中配送提示的测试数据。`python3 tests/e2e/batch.py --only jest locale guest history fulfillment refund recovery` 迁移、schema diff、pnpm build、Jest 集成（含退款 8/8）、guest/history/refund/recovery 通过；locale 执行完断言后超出外层 160s，fulfillment 在页面水合前打开选择框超时。改为等待翻译中心真实加载响应；复用该构建新隔离库串行运行 batch.py 的 locale 和 fulfillment（外层 350s）均通过。
- `localized-notice.cjs`、`storefront-localization.cjs`、`refund.integration.test.ts` 验证 320/1024/1920、键盘、候选预览、漏变量和未审批拒绝、日语偏好覆盖英文交易，停用后回退、物流重放与历史不变、原币 USD 20/10；购物切语保留输入，中文地址校验，无新增翻译任务；离线 SDK 首付拒绝后恢复、旧单及购物车保留。另以 catalog 定向加载 `offer-worker.cjs`，回环只收到遮蔽变量和静态原文，未发送实际客户或金额。无生产或真实外发，跨流程同单计数归 F3。
- `pnpm type-check`、`pnpm lint:check`（0 错误，192 警告）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（312/312）、`openspec validate localize-shopping-and-notifications --strict`、`openspec validate --all --strict`（93/93）、差异和 UTF-8 检查通过。
