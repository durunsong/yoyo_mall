# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#151 E1 让热搜配置和商品检索跟随语言](https://github.com/durunsong/yoyo_mall/issues/151) · `YO-L10N-V1-E1` · `main`

直接前置：[#149 D3](https://github.com/durunsong/yoyo_mall/issues/149) `publish-multilingual-products`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [x] 1.1 准备可复用的隔离数据：旧中英手机配件搜索配置；商品、分类、关键词各一项，日语译名和别名、两个市场、一件禁售商品。验证基线可重复初始化。
- [x] 1.2 先写并运行最小失败用例，断言「按语言发布搜索提示、热词和别名，使不同语言的检索和点击都指向正确的可售资源，不改变原有推荐意图」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [x] 2.1 实施旧字段兼容读写、稳定目标和语种适配；D4 扫描与重排后比对目标、开关、市场和排序。
- [x] 2.2 接入原页编辑、别名冲突提示和审核；验证占位文案更新、未译热词隐藏、未审项不泄漏。
- [x] 2.3 扩展译名召回、去重和统计，接入 `search-prompts.cjs`、`bilingual-search.cjs`；核对多语、SKU、恢复和全程零外呼。
- [x] 2.4 验证兼容与恢复：以旧中英条目建立稳定映射，验证旧接口写两语不删除第三语。回退到兼容读时保留扩展译文并重建有效索引，核对历史点击目标。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [x] 3.1 实现 AC1 自动化：从中文配置发布日语，依次点击商品、分类和关键词，再切市场或改变排序。预期：标签和占位随语言，市场独有推荐只在指定市场出现；点击与搜索均命中同一可售 ID，列表计数去重，排序不串译。
- [x] 3.2 实现 AC2 自动化：设置冲突别名、禁售商品与未审译名并检查联想和索引。预期：重复别名冲突有明确提示；停用/下架/禁售和未审内容不可被联想或索引泄漏，旧中英结果与搜索统计仍可用。
- [x] 3.3 实现 AC3 自动化：用历史补译扫描旧条目，恢复发布版后刷新搜索框并查询。预期：新增语种历史补译可发现旧配置；恢复后新会话与接口同步，顾客搜索无外呼。复用 `search-prompts.cjs`、`bilingual-search.cjs`。
- [x] 3.4 补 `multilingual-catalog-search` 消费方断言：日语别名和英语名称指向同一商品，另一匹配商品在当前市场禁售，日语、英文及 SKU 查询均能定位同一可售商品；联想与列表均不泄漏禁售品，统计按稳定目标记录。
- [x] 3.5 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only catalog indexing legacy`；从浏览器进入 `/admin/settings` → 搜索配置；前台首页搜索框 → 热门项/联想/零结果推荐 → `/products?search=…` → 商品详情。确认新增用例有执行记录。
- [x] 3.6 复核业务结果与失败路径：只写中文提示和热词，异步后修订日语并发布；切语检查占位和热词，点各类目标，按日语译名、别名、英文和 SKU 搜索。再重排、改市场、停用和回滚。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [x] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate localize-search-discovery --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [x] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
