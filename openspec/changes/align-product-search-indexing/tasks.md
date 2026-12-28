# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#16 让商品分享和搜索索引指向有效页面](https://github.com/durunsong/yoyo_mall/issues/16) · `main` / B · `YO-SHOP-29a464d-14`

前置：[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/product-indexing/spec.md)

## 1. 商品分享

- [x] 1.1 补自动化回归：用两种语言分别打开两个有效商品及历史有效链接，断言标题与规范地址区分商品，主图、语言替代、库存和原币价格正确，没有未经确认评分。先运行并记录未满足的断言或已有保护。
- [x] 1.2 从同一已发布商品查询生成页面和元信息，复用现有 SEO 工具及 #6 可访问语言入口，不为不存在的路径生成替代链接。重跑本组用例，核实「商品分享」断言通过。

## 2. 公开索引

- [x] 2.1 补自动化回归：读取站点地图和抓取规则并逐项访问链接，断言域名一致，账户、购物车、支付、下架商品和无效分类不进入索引清单。先运行并记录未满足的断言或已有保护。
- [x] 2.2 让布局、robots 和 sitemap 使用同一站点来源与公开范围，过滤动态失效记录并排除私有和交易页。重跑本组用例，核实「公开索引」断言通过。

## 3. 下架与临时异常

- [x] 3.1 补自动化回归：先访问不存在和下架的商品，再中断已发布商品查询并恢复，断言前者不返回在售详情，后者可重试并恢复，未被当成永久下架。先运行并记录未满足的断言或已有保护。
- [x] 3.2 让 getProductDetail 区分确定无记录与服务失败，前者进入未找到响应，后者走可恢复错误路径，不把异常转换为 null。重跑本组用例，核实「下架与临时异常」断言通过。

## 4. 集成验证

- [x] 4.1 回归商品查询和 catalog-fallback，启动隔离构建后检查两语言的实际 HTTP 状态、head、结构化数据、sitemap.xml 和 robots.txt。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

基于 #15 `0e3436e`，目标 main `bd920c7`。先复现规范地址指向首页、私有页混入 sitemap、故障变成空商品，再运行 catalog-fallback 与 seo-metadata，6/6 通过。

- AC1：`NEXT_PUBLIC_APP_URL=http://127.0.0.1:35016 pnpm build` 后运行 `tests/e2e/indexing.cjs`。Chrome 中英文分别访问 USD 有货、EUR 售罄和旧 ID；断言语言、标题、主图、规范地址、替代语言、原币及库存、无虚构评分、含标签描述安全序列化。按 Next.js 16.3.3 文档，浏览器检查流式 DOM，分享抓取请求直接断言原始 head。
- AC2：本机隔离 PostgreSQL 18.1，实读 robots.txt 和 sitemap.xml，最终 29 个公开地址逐个 GET 200；不含交易、账户、无效分类和下架商品。
- AC3：文档请求在根 loading 流式响应前检查上架状态。未知和下架 404；锁表注入超时返回 503/no-store，无商品结构化数据，释放后点击重试可恢复。未做线上抓取或排名检查。
- `pnpm exec prisma validate`、`pnpm type-check`、构建通过；`pnpm exec eslint src --no-fix` 0 错误、271 警告；`node scripts/check-storefront-i18n.cjs` 520 处，缺键注入按预期失败。`pnpm exec jest --runInBand --silent` 与分库回归 104 + 6 + 6 + 6 + 5 + 1 + 3 = 131 通过。另跑 storefront-localization、catalog、reviews 通过。全链路交 #27。
