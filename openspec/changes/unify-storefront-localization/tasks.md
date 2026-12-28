# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#6 统一双语路由与购物文案](https://github.com/durunsong/yoyo_mall/issues/6) · `main` / A · `YO-SHOP-29a464d-04`

前置：无，可独立开始。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/storefront-localization/spec.md)

## 1. 语言来源

- [x] 1.1 补自动化回归：浏览器偏好为中文却打开 /en-US，再刷新并访问无语言路径及未知一级路径，断言显式路径显示英文，无前缀遵循用户选择和默认策略，未知路径不展示首页。先运行并记录未满足的断言或已有保护。
- [x] 1.2 让服务端布局、标题、html lang 与 use-i18n 消费同一个解析结果；仅匹配受支持的地区码，不让动态段兜底所有路径。重跑本组用例，核实「语言来源」断言通过。

## 2. 切换时保留上下文

- [x] 2.1 补自动化回归：搜索翻页后切换语言，进入原详情、加购并刷新结算，断言商品、查询条件、页码、购物车和币种保留，标题、正文和控件语言一致。先运行并记录未满足的断言或已有保护。
- [x] 2.2 在既有导航上保留 pathname 对应目标与 search 参数，持续保存用户选择，不强制生成不存在的地区子路由。重跑本组用例，核实「切换时保留上下文」断言通过。

## 3. 缺词与空态

- [x] 3.1 补自动化回归：移除两套词典中的同一购物键并打开空列表、无评价和配送说明，断言静态检查失败，运行时有可读回退，控件不显示 resetFilters、noProducts 或 freeShippingDesc。先运行并记录未满足的断言或已有保护。
- [x] 3.2 按调用点而非两份词典互比建立键清单，补齐双语词条并让备用文案生效；动态状态用界面用例逐一验证。重跑本组用例，核实「缺词与空态」断言通过。

## 4. 集成验证

- [x] 4.1 扩展 root-page 与购物界面测试，覆盖英文、中文、移动端键盘及读屏名称；运行缺键校验并用故意缺键样例证明会报错。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

- 集成版本：基于 [#4](https://github.com/durunsong/yoyo_mall/issues/4) `3d36eb8`（含 #3、#5、#7）联调结算表单及购物车，先合前置。Node 22.23.2 / pnpm 9.15.9 / Next 16.3.3，PostgreSQL 18.1 隔离库，Chrome 与宿主 Playwright。未修改币种、地区和订单数据规则。
- AC1：`node tests/e2e/storefront-localization.cjs`，临时登录、127.0.0.1:35006、`yoyo_locale_test`、`YOYO_LOCALE_TEST=1`。移动 390×844 菜单键盘 Enter 切换、Escape 退出、双语搜索空态和详情无评价、配送文案、按钮名称、加购后结算刷新均通过。模拟服务故障、购物车加载/变化、待付重试的界面另由既有三条 E2E 回归。未使用实体读屏器。
- AC2：旧版无前缀忽略用户选择，根跳转丢失重复参数；修复后根路由和语言单测通过。仅本地存储的旧选择可在无前缀商品页面挂载后迁移到 Cookie；首个服务端请求不能读取浏览器本地存储。显式英文首页覆盖中文浏览器设置，刷新仍为英文。动态兜底原返回流式 200，改为两个明确首页入口，未知一级路径返回 404。搜索第 2 页切换后链接及筛选、结算表单已填内容、USD 价格保持；标题、正文和 html lang 一致。运营自定义文案不自动翻译。
- AC3：`node scripts/check-storefront-i18n.cjs` 初次发现双语各 41 处缺键或键类型不符；最终按 AST 检查两语各 514 次购物调用通过。`--simulate-missing` 同时去掉两语 resetFilters 和导航 products，逐语报缺，按预期退出 1。缺键搜索控件、购物车错误状态与正常词典均有界面验证。
- `pnpm build`、`pnpm type-check`、`pnpm exec eslint src --no-fix`（0 错误、282 警告）通过。`pnpm exec jest --runInBand --silent` 地址库 94 例，分库单跑 currency.integration、cart.integration、reservations.integration 分别 6、3、6，共 109 例通过。相同构建的 `node tests/e2e/cart-sync.cjs`、`node tests/e2e/shipping.cjs`、`node --require tsx/cjs tests/e2e/reservations.cjs` 均通过。支付为模拟，不对外收款。
