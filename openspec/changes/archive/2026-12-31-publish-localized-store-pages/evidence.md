## C4 · 管理店铺导航自定义页面与本地化素材

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。依赖 [C1 #110](https://github.com/durunsong/yoyo_mall/pull/110)、[A6 #100](https://github.com/durunsong/yoyo_mall/pull/100)、[B1 #102](https://github.com/durunsong/yoyo_mall/pull/102)，实际还需先合 [C3 #112](https://github.com/durunsong/yoyo_mall/pull/112) 及其前置，复用已确认市场、保护定时装修快照素材。集成基线 `d5ae6f9b9077323598b003554105a319e3a2391b`。全链验收归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/settings` 链接到 `/admin/footer-config` 的自定义页面；管理端保存草稿、按语言与市场预览、选择历史图片、发布或撤下。`/pages/[slug]`、顶部菜单、页脚共用同一发布版本，市场优先、通用兜底；不借用其他语言，不允许任意跳转或覆盖保留路径。政策仍走独立审批。重新访问时刷新，不向已打开页面推送。
- `20261230001900_store_pages` 只增页面及历史版本表，旧链接、图片和配置不回填。版本冲突拒绝，失败保留上一版。隔离库隐藏新表后两次读取均不改变旧数据，恢复表后发布版本仍可读。新上传使用独立文件名；删除前批量检查引用（含历史版本、订单和装修快照），拒绝非规范键与整批在用素材。数据库与外部存储不共享事务；引用检查不是分布式锁。
- 红灯复现缺页面和版本接口、同名上传没有独立键、非法删除键未被拦截。`tests/e2e/store-pages.cjs` 真实管理员登录，GB 两语上传、预览、保存、键盘发布、移动菜单和页脚跳转；US 无入口。重复路径、旧稿 409，危险目标/政策路径 400，未登录 401；更新英文图后中文不变，旧图仍可读、删除 409，撤下英文后无死链。上传使用组件真实选文件和本地图片响应替身，另测上传处理器与权限，未接真实 OSS、生产库、支付或外发邮件。
- 用户免用 engineering-standards，无外部案例及 SHA；采用项目约定及安装版 Next 16.3.3 Route Handlers、Dynamic Segments、Server and Client Components、Image。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- 最终 `pnpm type-check`、`node scripts/check-storefront-i18n.cjs`（525 处）、`pnpm lint:check`（0 错 203 警告）、`python3 tests/e2e/batch.py --only jest home support legacy locale` 退出 0；批次 b0b13d4b8d52 已清理，迁移/结构对照、生产构建、301 项 Jest 和 4 组浏览器通过。
