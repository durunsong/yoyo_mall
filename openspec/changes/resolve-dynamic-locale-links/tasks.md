# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#139 A3 让新语言链接和搜索索引自动生效](https://github.com/durunsong/yoyo_mall/issues/139) · `YO-L10N-V1-A3` · `main`

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#138 A2](https://github.com/durunsong/yoyo_mall/issues/138) `publish-runtime-language-packs`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [ ] 1.1 准备可复用的隔离数据：已发布中英及日语包、法语草稿，同一可售商品带旧 ID 链接、日语标题、分类及筛选词。验证基线可重复初始化。
- [ ] 1.2 先写并运行最小失败用例，断言「根据已发布语言解析公共链接，切语时保持资源和交易上下文，对无效地址沿用既有错误与回退规则」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [ ] 2.1 统一代理匹配、页面解析与链接构造；用旧 ID、slug、lang、回跳和预取矩阵验证不丢参数。
- [ ] 2.2 接入动态商城页面和语言切换；验证首屏与水合后资源、偏好和规格一致。
- [ ] 2.3 复用公开过滤生成元数据与站点地图；核对停用、预览、下架和服务异常响应。
- [ ] 2.4 验证兼容与恢复：先对比新旧链接解析和跳转链，再开启动态路径。回退时撤下新语种公开入口和索引，保留原中英链接及 ID 解析。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [ ] 3.1 实现 AC1 自动化：从含搜索、筛选和已选规格的旧链接切日语，再匿名直达。预期：查询参数未丢，目标商品和选中规格不变，URL、html lang、SSR 与客户端一致；切语言不改市场、地址或交易币。
- [ ] 3.2 实现 AC2 自动化：抓取站点地图后停用日语，并请求未知语言或下架商品。预期：公开索引仅列符合条件的版本；停用后按已有回退或不可用规则处理，无循环跳转；未知语言路径和下架资源不能返回可索引的虚假页面。
- [ ] 3.3 实现 AC3 自动化：预取链接后从登录、私有页和后台回跳。预期：回归老链接、登录回跳、私有页面与后台路由，直接访问和客户端切换均无翻译外呼。
- [ ] 3.4 补 `localized-search-indexing` 消费方断言：同一商品有日语已发布版和法语预览版，随后日语被停用，预览不出现在公开元数据中；停用后日语链接从索引移除，其他可用版本仍指向同一资源。
- [ ] 3.5 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only indexing locale catalog`；从浏览器进入 `/en-US/products`、`/products?lang=zh-CN`、分类、`/pages/{slug}`、`/deals`、`/sitemap.xml`，新增 `/{locale}/products/{slug}`。确认新增用例有执行记录。
- [ ] 3.6 复核业务结果与失败路径：从旧链接切日语，复制商品链接到匿名窗口；刷新、后退，检查首屏和元数据，再停用日语并访问原链接。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [ ] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate resolve-dynamic-locale-links --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [ ] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
