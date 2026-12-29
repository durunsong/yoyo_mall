# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#14 按真实分类和条件找到商品](https://github.com/durunsong/yoyo_mall/issues/14) · `main` / B · `YO-SHOP-29a464d-12`

前置：[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/catalog-discovery/spec.md)

## 1. 分类边界

- [x] 1.1 补自动化回归：从导航或 /categories 打开父类、旧 slug 和已失效分类，断言前两者只显示对应已发布商品，失效项提示清除筛选。先运行并记录未满足的断言或已有保护。
- [x] 1.2 以实际分类生成入口，统一将 ID 与 slug 解析为分类集合，明确区分未传分类和解析失败，过滤未上架商品。重跑本组用例，核实「分类边界」断言通过。

## 2. 条件与历史

- [x] 2.1 补自动化回归：组合筛选后翻页、进入详情返回、复制链接并逐项移除条件，断言结果、数量和排序一致，返回保留原页，修改筛选回第一页。先运行并记录未满足的断言或已有保护。
- [x] 2.2 扩展 buildProductQueryString 与服务端查询解析，列表和计数共用过滤条件，以稳定次序分页，避免仅过滤当前页。重跑本组用例，核实「条件与历史」断言通过。

## 3. 搜索与恢复

- [x] 3.1 补自动化回归：输入与相似名称重叠的准确 SKU、无结果词，再模拟查询失败，断言可找到对应在售商品，空结果可清除条件，故障可重试。先运行并记录未满足的断言或已有保护。
- [x] 3.2 在 getProductList 优先匹配商品或有效规格的准确 SKU，保留关键词检索；用 #6 的双语状态与可键盘操作的提交、清空和重试入口。重跑本组用例，核实「搜索与恢复」断言通过。

## 4. 集成验证

- [x] 4.1 扩展 products/query 与 product-search 测试，复核父子分类、库存、准确 SKU、分页计数和 URL 往返，并实测双语手机与桌面键盘。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

基于 #13 `e1b2a6d`，目标 main `bd920c7`。测试先复现多余商品（期望 2 实得 3）、故障被当成空列表、URL 丢失价格/库存、name 分享链接排序框空白，再修复。

- AC1：隔离 PostgreSQL 18.1，父分类 ID/slug 与子分类只列已发布商品；停用及不存在分类不退化为全部，清除恢复。
- AC2：`tests/e2e/catalog.cjs` 实跑本机生产构建，价格 + 库存 + 搜索 + 名称排序，翻页、详情返回、复制链接和改条件回第一页均通过。Jest 验证启用规格准确 SKU 优先、占用后余量及跨页去重。
- AC3：Chrome 英文桌面键盘及中文 390px 触控通过；无结果、锁表触发读取超时与释放后重试分开验证。另跑 guest-cart、storefront-home、storefront-localization 均通过。
- `pnpm exec prisma validate`、`pnpm type-check`、`pnpm build` 通过；`pnpm exec eslint src --no-fix` 0 错误、275 警告；`node scripts/check-storefront-i18n.cjs` 双语 519 处，缺键注入按预期失败。`pnpm exec jest --runInBand --silent` 加各自独立测试库复跑，101 + 6 + 6 + 6 + 5 + 1 = 125 通过。未替代 #27 总验收。

## 5. 存量目录发布回归

- [x] 5.1 `python3 tests/e2e/batch.py --only legacy` 在旧字段集先复现列表、详情和实时接口均为 500。另在 30 表旧模型及合成样本复现三处缺列，改后复验双语首页、列表、准确 SKU、详情、实时规格、草稿 404 与购物车预览。
- [x] 5.2 新版库复跑 `--only legacy variant visibility`，核实规格图、价格、库存和管理范围。校验匿名 GET 的发布检查脚本在旧结构本地样本上通过。
- [x] 5.3 登录实测旧库加购、超量拒绝、改量及收藏。草稿收藏先复现 200，修正后返回 404，已下架商品从列表隐藏。`python3 tests/e2e/batch.py` 通过 24 条隔离库迁移、102 页构建、分库 Jest 184 项及 Chrome 20 组（模拟支付）。类型检查、双语检查通过，lint 0 错误。以上不代替正式站部署后检查或数据库升级。
