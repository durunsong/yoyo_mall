## A5 · 翻译首页与商详运营配置

先合入 [A1 #95](https://github.com/durunsong/yoyo_mall/pull/95)，本项不依赖 A2–A4。目标 `main` 基线 `bbf35959b6eddd831f654e921e5652aa15930ae2`，本项联调基于 A1 `cefb41948640ee60477c250a3d98a5e12aece1b7`，非 A4 集成版。并线时需核对布局、商详、设置和索引。

- `/admin/home-config` 先为旧模块分配并保存 ID，再按 ID 编辑、预览和合并两语标题、副标题与按钮，保留原字段、顺序和商品 ID。不再通过「精选商品」猜测模块类型。原本未渲染的三类模块留第三期。
- `/admin/home-config/banners`、`/admin/settings` 编辑横幅图和 alt、公告、页脚介绍、商详推荐、评价和分享。公开页按目标、默认、原文解析文字，图片只退回原图；管理员保存校验地址、角色和版本，拒绝过期更新。新请求读取发布值，不向已打开的标签页推送。
- 增量 `20261230000500_campaign_copy`，先部署表再开写。隔离旧库重放，商品 BILLY、价格 55 未变；写入双语样本后隐藏再恢复表，品牌译文保留。旧读路径缺表回原值，回滚停写、恢复前版应用并保留表。未改生产。

## 验收与复跑

- 红灯：英文 Weekly Picks 为空，非法跳转写入返回 200 而非 400。修复后单测与真实入口通过。`tests/e2e/campaign-copy.cjs` 由 home 运行：两条无 ID 旧模块含自定义「精选商品」，补标识、键盘双语输入、预览、鼠标拖动排序、模拟 503 后重试、单改英文保留中文，过期拒绝。桌面及 390px 手机核对本周精选 / Weekly Picks、两张 SVG 及 alt、公告、页脚、商详和分享弹层，验证停用与缺图回原图。匿名 401、会员 403。未宣称键盘拖动；跨项复用交 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。
- 回归修正：旧服务测试仍假设八份政策缺失，改为核对已审两语四项和唯一待核联系方式；商品卡评分与条数已分元素，改为检查同组 4.2 和 (25)。初跑角标布局与拖动后立即点击存在竞态，等待布局和排序动画后复跑，保留坐标和请求断言。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、临时 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`python3 tests/e2e/batch.py --only jest home locale settings legacy reviews support` 退出 0，迁移对照、生产构建、250 项分库 Jest、6 组浏览器通过。`pnpm type-check`、`pnpm lint:check`（0 错误、206 警告）、`node scripts/check-storefront-i18n.cjs`（526 处）、`openspec validate --all --strict`（31/31）通过。
- 用户豁免 engineering-standards，无外部案例或版本。依据仓库规则、安装版 Next 国际化、路由与路径重验证指南。
