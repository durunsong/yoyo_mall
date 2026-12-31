# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#154 E4 翻译活动、优惠券与营销邮件文案](https://github.com/durunsong/yoyo_mall/issues/154) · `YO-L10N-V1-E4` · `main`

直接前置：[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [x] 1.1 准备可复用的隔离数据：中英已投放活动、已订阅的日语合成受众、已退订用户、带金额/日期/退订占位的邮件模板。验证基线可重复初始化。
- [x] 1.2 先写并运行最小失败用例，断言「让活动、券说明和营销邮件使用已确认的本地化模板，翻译不触发发送，也不改变折扣或订阅资格」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [x] 2.1 登记活动和邮件可译字段，接入 D4、原页编辑和受保护的模板变量；验证请求不含受众信息。
- [x] 2.2 对接活动页和购物车的已批文案；验证资格、有效期、券码、折扣不因译文改变。
- [x] 2.3 将审核绑定模板版本并复核订阅；隔离投递器断言修改失效、退订零发送及合法样本一次。
- [x] 2.4 验证兼容与恢复：沿用旧活动和发送历史，D4 只生成候选。异常时停用新模板，回到有效已批版或阻断投递，不重放历史发送。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [x] 3.1 实现 AC1 自动化：预览并发布日语活动和券文案，切换语言、时段与销售市场。预期：活动和券文案随语言，切换前后优惠金额和资格不变，未到时间或禁售市场不投放。
- [x] 3.2 实现 AC2 自动化：修改模板或移除变量，再对合法、未订阅和已退订样本测试投递。预期：模板变量被破坏、未审或翻译后旧审批失效时阻断；未订阅或已退订不发送，合法样本仅投递一次。
- [x] 3.3 实现 AC3 自动化：扫描历史活动并检查出站记录及旧投递历史。预期：历史活动可补译，翻译请求与日志无受众资料，模板修改不重写旧发送记录；不发真实营销邮件。
- [x] 3.4 补 `market-promotion-eligibility` 消费方断言：切换语言后在活动有效期内外、可售和禁售市场分别尝试用券，仅可用市场和时段按原券规则计价；译文不能修改券码、金额、优惠资格或投放范围。
- [x] 3.5 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only promotions audiences mail`；从浏览器进入 `/admin/promotions` 和 `/admin/email` → 预览/审核；`/{locale}/deals` → `/cart`；隔离邮件收件箱。确认新增用例有执行记录。
- [x] 3.6 复核业务结果与失败路径：新增日语、修订活动和邮件，预览后分别审批；切语查看同券折扣，模拟变量缺失、过期和退订，再用测试投递器验证。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [x] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate translate-promotions-and-mail --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [x] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
