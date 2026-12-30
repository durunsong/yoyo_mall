## A6 · 统一导航页脚与服务内容翻译

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），先合入 [A1 #95](https://github.com/durunsong/yoyo_mall/pull/95)。实际联调基线为 A1 `cefb41948640ee60477c250a3d98a5e12aece1b7`，不是 A2–A5 合并版。并线时复核布局、设置、页脚及索引。

- `/admin/footer-config` 复用原区块和链接双语列，限制目标为支持的站内路径和 HTTPS。服务编辑器界面语言独立于编辑语种，不翻译整个后台。只批准已保存的指定版本，核对来源、权限和版本；保留有效历史审批，明确撤回不回退。联系信息核验绑定记录和修改时间。站点译名可选，保留品牌原名。
- 顶栏、页脚、帮助和直达共用发布结果。新进入服务页时重新请求，避免持久布局复用已撤回正文；不对停留页实时推送。当前只读原站 `store`，不信任客户端市场参数，后续由 [B4 #67](https://github.com/durunsong/yoyo_mall/issues/67) 接入已校验市场。无跨市场或跨语种的政策兜底。
- 新增 `20261230000600_service_releases`。隔离旧库应用迁移，核对原三列标题、三列链接名和 href，隐藏再恢复新表后草稿仍在；未补录、未动生产。缺表时只兼容旧核准数据。先部署表再开放写入；已有撤回记录时不能降级到忽略新表的读路径，应暂停写入、保留表并恢复支持撤回标记的应用。

## 验收与复跑

- 单测红灯：帮助标题仍为 Help center 而非 Buying guide，同范围新版未生效。浏览器另复现：顾客已打开首页，管理员撤回后再点页脚仍见旧版。修复后同标签页验证为不可用。
- `tests/e2e/service-releases.cjs` 随 support 执行：旧英文帮助名改为 Buying guide、中文选购指南不变；发布前后从页脚、帮助、直达核对，两语、键盘、390px 手机刷新、另市场同语隔离、过期冲突和联系值更改后失效。核准合成地址「测试区 A-07 / Desk 02」后用语言首页再进 `/contact`，原文一致。locale 覆盖原品牌与站点译名、权限；legacy 覆盖缺表。样本交 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 跨期复用。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`python3 tests/e2e/batch.py --only jest support locale legacy settings` 退出 0，迁移对照、生产构建、247 项分库 Jest、4 组浏览器通过。追加两语地址及八份基线政策断言后基于同一构建重跑 support 通过。`pnpm type-check`、`pnpm lint:check`（0 错误、206 警告）、`node scripts/check-storefront-i18n.cjs`（526 处）、`openspec validate --all --strict`（31/31）通过。
- 按用户要求不使用 engineering-standards，无外部案例或 SHA。依据项目规范、安装版 Next 国际化、Route Handler、路径重验证指南及上述行为检查。
