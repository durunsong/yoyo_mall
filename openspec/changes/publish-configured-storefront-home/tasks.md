# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#8 让首页优先展示真实商品和运营配置](https://github.com/durunsong/yoyo_mall/issues/8) · `main` / A · `YO-SHOP-29a464d-06`

前置：无，可独立开始。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/storefront-home/spec.md)

## 1. 首屏发布

- [x] 1.1 补自动化回归：运营发布、替换、关闭主图并更换精选，顾客从两种语言首页访问，断言有效主图、主张及入口随配置生效，第二屏内商品可点且价格可见，下线内容不再出现。先运行并记录未满足的断言或已有保护。
- [x] 1.2 读取 HomeConfig.modules 和排序后的有效 HomeBanner，复用前后台配置接口与商品查询并刷新相关缓存，不另建配置中心。重跑本组用例，核实「首屏发布」断言通过。

## 2. 真实货架

- [x] 2.1 补自动化回归：只有三个分类、四件商品，部分商品同时是新品和精选，断言仅显示三个真实分类，少量商品不重复分组，无伪造折扣、时效或销量。先运行并记录未满足的断言或已有保护。
- [x] 2.2 精选按运营选择过滤在售商品，新品依据已确认的上架信息，缺依据收起；跨模块按商品去重，不用最新代替畅销。重跑本组用例，核实「真实货架」断言通过。

## 3. 小屏与异常

- [x] 3.1 补自动化回归：切换中英文并依次模拟坏图、零商品和目录超时，断言手机文案不裁切，有图片替代；骨架结束，空库引导选购去处，失败可重试。先运行并记录未满足的断言或已有保护。
- [x] 3.2 把商品区提前，改为内容自适应高度并保留键盘入口；从查询层区分加载、空和错误，避免空数组被当作持续加载。重跑本组用例，核实「小屏与异常」断言通过。

## 4. 集成验证

- [x] 4.1 扩展 home-banners 和 catalog-fallback 测试，检查桌面和 320、390×844、430 宽双语首屏、键盘焦点、图片替代及配置发布前后结果。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 实测记录

- 基于 main `29a464d` 与 #6 `329a011` 联调，双语入口已迁至 `src/app/{en-US,zh-CN}/page.tsx`，共享 StorefrontHome。按本仓库 AGENTS.md、Next 16.3.3 同版指南与本 Change 验收。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、隔离 PostgreSQL 18.1；不触及线上数据或对象存储。
- 红灯：目录故障误返回空、配置更新未刷新、分类查询失败被吞；浏览器复现 390 宽原价折扣溢出及首图在 hydration 前失败无替代。修复后 `pnpm type-check`、`pnpm build`、`pnpm exec eslint src --no-fix`（0 错误、279 警告）、`pnpm exec jest --runInBand --silent`（96 + 分库 currency 6 / cart 3 / reservations 6）、Prisma diff、`node scripts/check-storefront-i18n.cjs`（476 调用）通过。
- AC1：`node tests/e2e/storefront-home.cjs`（本地 Chrome、独立管理员和游客，服务端 Prisma socket_timeout=2，上传和图片使用本地响应）验证后台发布、替换标题图片和链接、调整精选与停用，前台双语桌面 1280 和 320/390/430×844、Tab/Shift+Tab、商品可点且价格在第二屏内。新库首发和更新已执行；修复图片时序后更新链路连续通过两次。
- AC2：三类四件商品，重复 ID 去重、真实价格及折扣无裁切；无确切上架时间或销量数据时不生成新品或畅销区。
- AC3：主图、商品坏图可替代；停用主图后回落可售商品；全部转草稿显示空库与选购入口；仅在测试库事务内锁表触发真实查询超时，释放后同页重试恢复。跨项终验归 #27。
