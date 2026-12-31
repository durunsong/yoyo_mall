# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#155 E5 贯通购物流程与订单通知的语言](https://github.com/durunsong/yoyo_mall/issues/155) · `YO-L10N-V1-E5` · `main`

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [ ] 1.1 准备可复用的隔离数据：语言偏好与交易语言不同的测试用户、既有英语订单、日语商品和模板、可模拟支付与邮件的隔离环境。验证基线可重复初始化。
- [ ] 1.2 先写并运行最小失败用例，断言「让购物界面使用当前语言的有效文案，并按通知偏好、交易语言和可用默认语顺序选择已发布通知模板，保留历史快照」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [ ] 2.1 对接注册、登录、购物车、结算、回跳及售后词典；验证失败提示和成功页不漏键且购物数据不变。
- [ ] 2.2 登记通知模板，支持修订、D4 补译和审批，核对出站数据不含订单及地址。
- [ ] 2.3 按通知偏好和交易快照选版后填入业务变量；重放事件验证历史不变、原币准确和发送幂等。
- [ ] 2.4 验证兼容与恢复：先对照中英模板与历史订单，接入 D4 后切换新增语种。回退使用原有效模板及已有消息记录，不重发历史通知。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [ ] 3.1 实现 AC1 自动化：切换购物语言后触发地址校验、支付失败和恢复，打开历史订单。预期：表单提示、按钮和结果页不漏内部键；交易金额、规格、地址、购物车不因换语重置，历史订单与通知不变。
- [ ] 3.2 实现 AC2 自动化：偏好不同于交易语言时重放履约、退款事件，再停用偏好语言。预期：新通知按偏好和回退选择，变量完整且币种来自订单；关键模板缺失/未审不能发布，错误可追踪且不重复发送。
- [ ] 3.3 实现 AC3 自动化：停用翻译服务，从注册登录到结算并读取新通知。预期：在翻译服务关闭下完成浏览、结算与通知渲染，外呼增量为零；回归对应购物及通知用例。
- [ ] 3.4 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only locale guest history fulfillment refund`；从浏览器进入 `/admin/translations` → 通知模板（扩展）→ 商城加购、结算 → `/admin/orders/{id}` 履约 → 顾客订单详情及通知。确认新增用例有执行记录。
- [ ] 3.5 复核业务结果与失败路径：修订并发布日语模板，切换购物语言、触发缺地址与支付失败后恢复下单；模拟发货、退款及停用偏好语言。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [ ] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate localize-shopping-and-notifications --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [ ] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
