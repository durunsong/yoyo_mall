# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#152 E2 在首页装修与公告中复用翻译编辑](https://github.com/durunsong/yoyo_mall/issues/152) · `YO-L10N-V1-E2` · `main`

直接前置：[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [x] 1.1 准备可复用的隔离数据：两个市场同一横幅不同素材，已发布首页、未发布布局改动和限时公告，日语包可用。验证基线可重复初始化。
- [x] 1.2 先写并运行最小失败用例，断言「将装修和公告译文绑定到具体内容版本与投放范围，独立发布某种语言时不带出其他布局或市场素材」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [x] 2.1 登记装修、横幅、公告和站点文案，接入同页修订和 D4 扫描；核对旧配置覆盖数。
- [x] 2.2 绑定版本、投放和时间预览；重排和迟到结果测试保证未选布局不变。
- [x] 2.3 接通首页和商详的有效版读取及缓存恢复；双市场检验素材、排期、链接和替代文字。
- [x] 2.4 验证兼容与恢复：从旧双语配置建立映射，D4 复扫并对照素材和链接。恢复时选历史有效投放及其文案，未发布布局仍保留为草稿。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [x] 3.1 实现 AC1 自动化：预览并只发布日语横幅、模块和限时公告，切换市场与时间。预期：各入口可从原页查看候选且历史扫描可找到；前台只展示有效时段和市场的已发布文案，按钮目标与素材不变。
- [x] 3.2 实现 AC2 自动化：拖动模块后让旧版本生成任务返回，检查另一市场和待发布布局。预期：重排不串稿、过期任务不能写入新装修版本；未选布局、其他市场和语言不受影响。
- [x] 3.3 实现 AC3 自动化：升级旧配置、切换预览并还原，分别移除替代文案或提供坏链接。预期：验证旧双语升级、预览隔离、缓存更新与回滚；缺替代文案及坏链接按既有规则提示或隐藏。
- [x] 3.4 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only home settings market_admin`；从浏览器进入 `/admin/home-config` → 编辑模块/市场预览；横幅和设置中的公告 → 商城语言首页及商品页。确认新增用例有执行记录。
- [x] 3.5 复核业务结果与失败路径：新增中文文案、修订日语按钮，预览并只发布日语；拖动模块、修改排期、切市场，恢复上版。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [x] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate translate-versioned-merchandising --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [x] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
