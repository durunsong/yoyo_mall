# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#153 E3 本地化导航、帮助页面与受审政策](https://github.com/durunsong/yoyo_mall/issues/153) · `YO-L10N-V1-E3` · `main`

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [ ] 1.1 准备可复用的隔离数据：旧中英链接、帮助富文本、已核准旧政策和新日语政策草稿，分开配置编辑与有权审核会话。验证基线可重复初始化。
- [ ] 1.2 先写并运行最小失败用例，断言「允许按语言发布导航和服务页面，但政策只有在对应版本获业务审批后才能被展示或用作回退」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [ ] 2.1 接入页脚、导航、帮助与页面字段到编辑器及 D4；验证旧链接、素材、联系方式保护和启停。
- [ ] 2.2 将政策修订绑定业务审批，统一直写、批量、撤回与恢复检查；断言未审及过期被拒。
- [ ] 2.3 在服务页、菜单及 F2 可读取的检查结果中标明有效版或审批缺口；逐个验证链接与核准回退。
- [ ] 2.4 验证兼容与恢复：沿用旧 slug 与核准版本，无法证明批准的旧内容不升级为新批准；撤回后只恢复适用的核准版本，缺失时交给 F2 阻断。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [ ] 3.1 实现 AC1 自动化：发布日语普通页面并从页脚、帮助页和旧链接访问。预期：菜单、帮助和页面按语言展示且链接有效；保留旧 slug 和图片，编辑未启用链接不使其上线。
- [ ] 3.2 实现 AC2 自动化：编辑与审核会话尝试直接批量发布、篡改结构或恢复撤回政策。预期：无权、未审、过期及破坏结构的政策不能上线，缺必需审批可在上线检查定位；恢复只取已核准版。
- [ ] 3.3 实现 AC3 自动化：在旧页面上执行历史扫描并查看合成样本的出站记录。预期：旧数据可读且补译计数可核，原始联系信息和用户资料不进入请求，证据中仅使用合成样本。
- [ ] 3.4 补 `localized-store-pages` 消费方断言：编辑未启用链接并发布同一页面的日语正文后刷新旧地址，原有 slug、图片及正文结构有效；未启用链接仍不展示，草稿不进入公开页面。
- [ ] 3.5 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only support indexing`；从浏览器进入 `/admin/footer-config` → 页面草稿/服务内容 → `/admin/translations` → 前台页脚、`/{locale}/pages/{slug}`、`/shipping`、`/returns`。确认新增用例有执行记录。
- [ ] 3.6 复核业务结果与失败路径：生成并修订后先发布普通页面；尝试批量放行政策，再走业务审批发布，撤回并检查回退。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [ ] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate translate-reviewed-store-pages --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [ ] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
