## C3 · 按市场预览定时发布并恢复装修版本

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），先合 [B4 #105](https://github.com/durunsong/yoyo_mall/pull/105) 和 [C2 #111](https://github.com/durunsong/yoyo_mall/pull/111) 及其前置；实际集成基线 `6345c310323f7372125c361acaa5ab07570c173d`。全链路归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/home-config` 分离通用即时保存和定时管理，快照含双语模块、轮播及图片引用。管理接口按角色保护，预览隔离、禁止索引，不写偏好。串行化事务防重叠，按 ID + revision 发布重放幂等，撤回、恢复、编辑及发布保留人员记录。恢复生成独立草稿，确认发布后才上线。发布前验证本地文件或已配置 OSS 的对象，拒绝无法核实的外站素材，旧版通用图片读取不变。未调用真实 OSS、生产库、付款或外发邮件。
- 新增 `20261230001800_home_releases` 表，不改旧行，不需补录。旧 HomeConfig 和 HomeBanner 保留为常驻基线。发布及撤回刷新路径；SSR 和 API 逐请求校验 UTC 半开区间，不依赖定时作业，市场专版优先，其次定时通用、常驻通用。已打开页面需重新访问才刷新。隔离 PG 中并发发布仅一项生效，旧 revision、删除素材拒绝，恢复新版本可追溯；隐藏新表重复读两次，旧行不变，恢复新表后重新读到恢复版。
- 初测缺少版本选择器与事务入口。`tests/e2e/home-releases.cjs` 从管理员首页配置使用键盘新增 GB 双语促销，切换预览语言/市场/390 和 1280 视口，US 禁售无入口；验证访客及爬虫拒绝、缺图 422、并发旧稿和时段覆盖 409、重复发布时间不变。浏览器回归中修正预览焦点和恢复时段（原样本与旧版重叠，按预期被拒），改为紧邻原结束时间。
- 用户免用 engineering-standards，无外部案例和 SHA；沿用项目约定及安装版 Next 16.3.3 Route Handlers、revalidatePath、cookies、Server and Client Components。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- 最终 `pnpm type-check`、`node scripts/check-storefront-i18n.cjs`（526 处双语）、`pnpm lint:check`（0 错 203 警告）、`python3 tests/e2e/batch.py --only jest home locale catalog` 退出 0。批次 61b3992565cd 已清理：迁移和结构对照、生产构建、295 项 Jest、3 组 Chrome 通过。GB 到点展示双语、到期回通用；US 不变。修改通用轮播未改已发布快照，恢复版重新发布及撤回后首页与公开 API 一致。
