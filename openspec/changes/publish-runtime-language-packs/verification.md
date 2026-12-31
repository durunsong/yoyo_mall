## A2 语言包交付与验证

基线 `main` `13469ab9de0f7e9d18ca3ae6c84a6d9b3f231100`，包含 A1 `5b6f7dda6bad75c764b171bd92d0d85d57a9e88a`，验收代码 `cff03a164e2b7e8bb0dff0da298e4e634e01d0c5`，后续只更新任务和本记录。用户明确不使用 `engineering-standards`，案例路径、版本不适用。按项目 AGENTS、Next.js 16.3.3 本地文档、鉴权/审计模式和 Change 实施。环境 Node 22.23.2、pnpm 9.15.9、OpenSpec 2.5.0、Docker 29.9.2 PostgreSQL 18.1、Playwright 1.61.1 + Chrome。

- 迁移 `20261231003900_runtime_language_packs` 新增不可变内容和发布指针；导入/预览限管理员，校验命名空间、关键键和占位符，支持缺项下载、回退、历史恢复、修订号冲突及审计。首屏只下发当前语种的顾客端词典，按请求固定版本，公开词典按命名空间响应。旧中英沿用内置文件。静态检查按文件、表达式摘要和出现次数限定旧例外；两个触发 Next lint 的后台站内链接改为 Link。
- RED：`pnpm exec jest --runInBand src/lib/i18n/language-pack.test.ts` 初始模块不存在；浏览器 `--only locale` 找不到“管理语言包 fr-FR”；原静态脚本未拦截硬编码。回归曾暴露未知地址 200、内部重写日语首屏错误，已改为动态首页和代理检查。
- GREEN：`python3 tests/e2e/batch.py --only locale cart settings` 三组退出 0。`tests/e2e/language-packs.cjs` 在同一次 `pnpm build` 隔离服务上，390px 管理员键盘导入、拒绝错变量/缺结算键/损坏 JSON、匿名 401 和普通用户 403、预览和缺项导出、未开放 404；匿名窗口日法 SSR、刷新、单命名空间下载、购物车菜单切语、结算登录弹窗、法语缺项回退中文，换版前后、过期 409 和恢复原版对照通过。样本以英文模板填充完整键集，替换可观察日法文案，不代表全站自然语言翻译质量；无外部翻译调用。动态商品链接归 A3，业务内容及生成、全链路分别归后续项和 F3。
- `pnpm db:generate`、隔离占位连接 `pnpm exec prisma validate`、`python3 tests/e2e/batch.py --only upgrade` 通过；迁移、重复执行、备份恢复的旧商品/库存/购物车/订单快照一致。未修改生产数据库。
- `pnpm type-check`、`pnpm lint:check`（0 错误 193 警告）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（75 套 257 项）、`node scripts/check-storefront-i18n.cjs`（551 处）通过；追加 `--simulate-hardcoded` 和 `--simulate-missing` 均按预期退出 1。`openspec validate publish-runtime-language-packs --strict` 及 `openspec validate --all --strict`（70/70）、暂存差异和 UTF-8 无 BOM/替换字符检查通过。未跑不相关全库集成组。

## 后续：完整日法候选包与切语无障碍名称

[总览 #135](https://github.com/durunsong/yoyo_mall/issues/135) · [A2 #138](https://github.com/durunsong/yoyo_mall/issues/138) · [F3 #136](https://github.com/durunsong/yoyo_mall/issues/136)。`main` `654456eddda88c4563aa0a0bc99e8546c38bfa6a` + [F3 #179](https://github.com/durunsong/yoyo_mall/pull/179) 头 `992ba5217cb86e1c2f1c50cbe051bf6aa20f5927`，本轮代码 `69df32b8a735c3b0c157b8eeb63f48967d2f3434`。沿用上述工具版本、项目规范及用户标准库豁免。仅补充 A2 样本、切换器和验收，不改发布协议或市场状态。

- 先红：两个候选包缺失；法语上下文下两种切换器的可访问名称都是中文；旧旅程样本仍为英文。早期临时驱动超时；首次构建中 A2 通过但 A3 等待写死的英文登录按钮失败，改为断言已导入的日语登录文案。F3 不再以英文拷贝只改几个按钮，改用同一对候选包，保留法语故意删除一个普通键、验证回退再补发的步骤。
- `node --test tests/market-packs.test.mjs` 2/2，`node tests/e2e/l10n-copy.cjs` 通过。实际 `validatePack` 两包各 1031/1031，无缺项、无错误。删除新增的 `navigation.changeLanguage` 后旧包仍通过，仅报告该非关键键缺失。`pnpm exec jest --runInBand src/components/ui/language-switcher.test.tsx` 两种模式均通过。`node scripts/check-storefront-i18n.cjs` 556，`--simulate-hardcoded` 和 `--simulate-missing` 均按预期拒绝。
- `python3 tests/e2e/batch.py --only locale cart settings l10n_journey` 退出 0，含 `pnpm build`、69 次迁移、升级和恢复；隔离批次 `8e2bf4365035` 的 upgrade、cart、settings、locale、l10n_journey 五组全部通过。后台键盘导入、公开 SSR、刷新、法语切日语、登录、日语恢复上一版、错误回退及动态商品链接均通过。同一构建下先日后法，保存并关页时商品调用 0，后台 10 个任务完成；两笔 JPY 2200、一笔 EUR 17.60 完成模拟收款、发货、原币退款及消息核对，库存 9 → 6。各购物阶段翻译调用增量 0，翻译、支付等外部服务使用隔离替身。
- `pnpm type-check`、`pnpm lint:check`（0 错误、192 警告）、非集成 Jest `--runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（97 套 322 项），A2、F3 及全部 OpenSpec 严格校验通过。未重跑其他分库全量；[使用说明](../../../docs/language-packs/README.md)。人工语言质量、市场承诺、合规及生产审批不属于自动测试结论，未导入线上环境。
