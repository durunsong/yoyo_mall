# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#156 F1 按市场复用语言和已验证的交易币种](https://github.com/durunsong/yoyo_mall/issues/156) · `YO-L10N-V1-F1` · `main`

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#149 D3](https://github.com/durunsong/yoyo_mall/issues/149) `publish-multilingual-products`、[#155 E5](https://github.com/durunsong/yoyo_mall/issues/155) `localize-shopping-and-notifications`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [ ] 1.1 准备可复用的隔离数据：日本 JPY、法国 EUR 和已有 US 双币测试市场；同一商品和固定地址，准备不可用线路、无价格及仅展示的币种。验证基线可重复初始化。
- [ ] 1.2 先写并运行最小失败用例，断言「让市场复用已开放语言与经验证的交易币种，分开处理语言、币种和国家变更，保留原币精度及历史订单」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [ ] 2.1 统一允许语言、默认值、手选优先与地区格式；断言语言变化不触发报价或重置地址。
- [ ] 2.2 从已验证的支付退款和价格能力筛选交易币，测试 JPY、EUR 精度舍入、原币退款和仅展示阻断。
- [ ] 2.3 接入地址、邮编和电话规则与换国重检；核对配送、税费、优惠、禁售、异常证件需求及旧市场。
- [ ] 2.4 验证兼容与恢复：旧市场未配置扩展字段时保持原口径；先对照 USD/EUR/GBP/JPY/CNY 和旧单，再启用样本市场。异常停用新增配置，不迁移历史金额。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [ ] 3.1 实现 AC1 自动化：在同一市场分别只换语言、确认换币，再变更国家。预期：日语界面可配日元或保持已选允许币；只切语言不重报价、不改地址或价格；换币明确确认并重算，换国家重查禁售、配送、优惠与税费。
- [ ] 3.2 实现 AC2 自动化：试算 JPY、EUR 和仅展示币种，分别撤销价格或配送能力。预期：JPY 与 EUR 精度、舍入和历史原币正确；展示能力不能绕过支付白名单，缺价格、运费口径不符、无有效线路或特殊证件需求明确阻断。
- [ ] 3.3 实现 AC3 自动化：填写区域地址并停用已选语言，再读取旧市场和订单。预期：必填、邮编和电话校验匹配配置，禁用语言偏好回退不擅自切交易币；老市场未设置新字段仍可按原规则使用。
- [ ] 3.4 补 `sales-market-eligibility` 消费方断言：用户选择仅展示币种或转入缺少有效配送或定价的国家，不能形成无效交易；给出具体阻断原因，既有订单按原币和原精度保留。
- [ ] 3.5 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only address cart market_currency market_price lanes landed refund`；从浏览器进入 `/admin/settings` → 销售市场、配送/计价；店头偏好 → 商品 → `/cart` → `/checkout`、`/account/addresses`。确认新增用例有执行记录。
- [ ] 3.6 复核业务结果与失败路径：分别只切语言、同市场只切允许币种、换国家；填写当地地址，核对报价变化和旧订单。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [ ] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate configure-regional-shopping-rules --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [ ] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
