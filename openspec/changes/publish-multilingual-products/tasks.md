# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#149 D3 保存并发布同一商品的多语言版本](https://github.com/durunsong/yoyo_mall/issues/149) · `YO-L10N-V1-D3` · `main`

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [ ] 1.1 准备可复用的隔离数据：上架条件满足的中文 T 恤，黑/白及 S/M 两规格，英日已就绪、法语仍运行；固定市场、价格与库存。验证基线可重复初始化。
- [ ] 1.2 先写并运行最小失败用例，断言「让同一商品按选定就绪语言一致发布，保留规格身份、库存和交易条件，未发布改稿对顾客不可见」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [ ] 2.1 接通商品、分类、规格和 SEO 的草稿快照及就绪面板；验证新建、重置和在售改稿都不意外公开。
- [ ] 2.2 实现等待或只选就绪组发布，校验上架及所选修订；用中断与重放验证商品及译文原子切换。
- [ ] 2.3 让列表批量和旧直写同样检查已审快照；匿名验证在售品改稿前后不会提前曝光或误下架。
- [ ] 2.4 统一列表、详情、分类和购物车的有效版读取；对照语言切换前后的 SKU、库存、币价与可选回退。
- [ ] 2.5 验证兼容与恢复：旧中英商品映射到当前有效版，不复制 SKU；核对上架状态和库存。出错时撤销未提交切换，已发布内容按 D2 恢复可用版，不回写库存或历史订单。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [ ] 3.1 实现 AC1 自动化：先存中文草稿、原页修订日语并只发中英日，再补发法语。预期：发布前游客不可见，发布后详情、分类、列表和购物车显示同一已审版本，日语为人工修订值；法语候选不泄漏，补发不改其他版本。
- [ ] 3.2 实现 AC2 自动化：同一市场多次切语并选黑色 M 加购，再模拟禁售和必填过期。预期：切换前后商品、规格 ID、选项、库存、数量、价格与币种一致；禁售、下架、必填缺失及过期组不能绕过检查。
- [ ] 3.3 实现 AC3 自动化：在发布中途注入异常，重放创建请求并访问旧 ID 地址。预期：模拟发布中断无部分上架，重复提交不重复建品；旧双语商品和按 ID 访问仍可用，验证公开 API 与刷新后结果。
- [ ] 3.4 实现 AC4 自动化：对在售商品只存改稿，分别从旧直写和列表批量入口尝试上架。预期：对已上架商品修改文案并只保存草稿：另一匿名会话仍读到安全的已发布版本，原商品不被误下架、未审改稿不提前曝光。确认发布后才切换；列表批量上架和旧直写入口也不得绕过。
- [ ] 3.5 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only catalog visibility variant cart locale`；从浏览器进入 `/admin/products` → 添加商品 → 保存草稿/一键翻译 → 原页改稿 → 保存并发布；商城分类 → `/{locale}/products/{slug}` → `/cart`。确认新增用例有执行记录。
- [ ] 3.6 复核业务结果与失败路径：预览并改日语名称，只发布中英日；匿名用户切换语言、选黑色 M 加购；补法语后单独发布，再改一项关键属性。用新会话对照 AC1–AC4，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [ ] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate publish-multilingual-products --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [ ] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
