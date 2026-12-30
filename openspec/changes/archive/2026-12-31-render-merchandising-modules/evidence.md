## C2 · 补齐首页三类模块的前台展示

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合 [A5 #99](https://github.com/durunsong/yoyo_mall/pull/99) 及含它的 [B5 #106](https://github.com/durunsong/yoyo_mall/pull/106) `7a2db8c060cd84892e2c5b9d7f7ac13024e9fb6c`、[C1 #110](https://github.com/durunsong/yoyo_mall/pull/110) `ea7e3cc25e2dc83ff1c3a9a16eda8bf9a7145688` 与各自前置。联调基线 `c3c9539bad4a1982e3d067c452b8f7e0a8003382`，保留 B5 公开筛选及 C1 管理员按 ID 定位。跨期验收归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 管理员配置双语促销、品牌图文和内容卡，确认后参与六类混排，先在只读弹窗预览当前语言与市场再保存。预览、公开 API、SSR 共享解析，沿用 A5 稳定标识与语言回退、B5 市场价和可售筛选，手选保持顺序并去重。未确认旧样例、未知模块、禁售或删除目标不公开，坏图降级为文字，原始历史 JSON 保留，不需要迁移。新图文只接受商品、分类或目录链接；不启用已退役品牌表。持久草稿及分市场定时版本归 [C3 #74](https://github.com/durunsong/yoyo_mall/issues/74)。
- 初测 `homePlan` 缺少混排结果，保存接受 `/admin`，旧组件用例未提供有序输入。`tests/e2e/home-features.cjs` 从 `/admin/home-config` 添加三个双语模块，拒绝未确认操作；真实拖动促销及品牌，预览时访客仍是原三类，未登录预览被拒绝。保存后两语 390px / 1280px 核对顺序、键盘打开六类目标；手选 B/A/B 展示 B/A，禁用再启用仍保留原数据。US 禁售 C、删除 D、旧样例、未知类型、错误跳转及坏图不影响相邻区块。复测覆盖拖放后的点击抑制及流式加载等待。未接生产、实付或外发邮件。
- 用户免用 engineering-standards，无外部案例与 SHA。沿用仓库规范、Next 16.3.3 安装版 Route Handlers、Server and Client Components、Image；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- 最终 `pnpm type-check`、`node scripts/check-storefront-i18n.cjs`（双语 526 处）、`pnpm lint:check`（0 错 204 警告）、`python3 tests/e2e/batch.py --only jest home visibility analytics catalog` 均退出 0：批次 a9dc8fe45d42，迁移、结构对照、生产构建、293 项 Jest（221 单测及 72 分库）、4 组浏览器通过并清理。
