# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#157 F2 引导运营预览、检查并开通新市场](https://github.com/durunsong/yoyo_mall/issues/157) · `YO-L10N-V1-F2` · `main`

直接前置：[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`、[#151 E1](https://github.com/durunsong/yoyo_mall/issues/151) `localize-search-discovery`、[#152 E2](https://github.com/durunsong/yoyo_mall/issues/152) `translate-versioned-merchandising`、[#153 E3](https://github.com/durunsong/yoyo_mall/issues/153) `translate-reviewed-store-pages`、[#154 E4](https://github.com/durunsong/yoyo_mall/issues/154) `translate-promotions-and-mail`、[#155 E5](https://github.com/durunsong/yoyo_mall/issues/155) `localize-shopping-and-notifications`、[#156 F1](https://github.com/durunsong/yoyo_mall/issues/156) `configure-regional-shopping-rules`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [x] 1.1 准备可复用的隔离数据：已开放中英市场和一批有价格/缺价格商品，日语筹备、未批政策、失效线路；另有可复用 EUR 市场。验证基线可重复初始化。
- [x] 1.2 先写并运行最小失败用例，断言「提供从停用市场草稿到预览、检查和启停的引导，最终确认时核对当前交易能力与内容审批，拒绝失效预览」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [x] 2.1 整合原页面和安全复制入口；核对复制结果无上线状态、审批或渠道授权。
- [x] 2.2 组合翻译、定价、费用、线路与政策检查并提供修复链接；逐项测试阻断、回退告警和商品排除。
- [x] 2.3 实现隔离预览、启停复核及幂等更新；验证并发撤回、旧入口绕过、重复发布及旧订单保护。
- [x] 2.4 验证兼容与恢复：保留原管理入口，直达启用操作同样复核，已有市场不批量改状态。异常停用新市场、撤销公开缓存并保留草稿和订单记录。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [x] 3.1 实现 AC1 自动化：筹备日本市场，逐项移除关键包、译文、价格、币种、线路、税费或政策，再排除未就绪商品。预期：向导显示缺失对象、严重度与修复入口；覆盖率不把回退当完成。未就绪商品可明确排除，不允许作为可售放行；核心缺项不得仅靠前端绕过。
- [x] 3.2 实现 AC2 自动化：预览后撤销线路并模拟越权，修复后启用再停用。预期：预览与最终发布一致，失效预览和越权被拦；草稿及复制对象不公开，成功后可选且只有已批内容，停用不改订单。
- [x] 3.3 实现 AC3 自动化：重复确认并复制安全配置建立法国草稿，复用已登记语言。预期：重复发布不重复建市场或生成翻译；复用同语言不重复翻译。既有后台直达入口和旧市场继续可用。
- [x] 3.4 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only settings market_admin market_price market_locale`；从浏览器进入 `/admin/settings` → 销售市场（新增开通引导）→ 翻译、价格、配送和合规入口 → 前台市场选择器。确认新增用例有执行记录。
- [x] 3.5 复核业务结果与失败路径：创建日本市场，逐项修复缺包、关键译文、价格、币种、物流、税费及政策；预览后并发撤销线路再发布，修复后发布并停用。复制配置创建法国草稿。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [x] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate guide-market-activation --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [x] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
