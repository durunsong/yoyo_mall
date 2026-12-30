## E4 · 统一多语言索引与商品分享卡

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），规格依赖 E3、B5、D3，基于 [E3 #122](https://github.com/durunsong/yoyo_mall/pull/122) `fef08ce833aae939b5329523b43e541951505502` 联调，先合该项和前置。全链路复验归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `public-index.ts` 按站点语言、名称发布及源版本和内容发布记录确定公开语言。首页、分类、商品、内容页共用规范路径、分享图和替代链接，动态站点地图排除筛选、预览和私有地址。已管理名称清空最后译文保留未发布标记，避免恢复旧双语索引。无迁移；无历史管理记录仍按旧站点兼容，不能反推原语言。旧 ID 与内容地址仍可读。
- Offer 仅使用稳定可购买的公开价格；个人市场报价不公开，不为个人偏好虚构市场地址。匿名 USD 29 → 私人 JPY 4217 → 匿名 USD 29，解析 HTML、JSON-LD、OG 及 `/sitemap.xml` 验证隔离、无价不造价、停语、撤回、下架和清空末译。红灯覆盖旧 ID 规范地址、个人价格泄漏和末译清空。`tests/e2e/localized-index.cjs` 经 indexing 执行，双语商品、分类、内容页，键盘、390px、权限、404 和锁表 503 重试；回归账户与支付返回。
- `python3 tests/e2e/batch.py --only jest indexing visibility locale support variant legacy` 批次 cc3a66649766 迁移结构、生产构建、330 项 Jest、indexing/visibility/support/variant/legacy 通过，locale 在切语时选中两处运费提示导致退出 1。复现后仅将断言限定在可见 main，同一构建重跑隔离 locale 批次 575c5f650e72 退出 0，含语言发布和购物偏好。`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（536 处）、`pnpm exec prettier --check`（SEO、页面与核心测试）通过。
- 用户免用 engineering-standards，无外部案例或 SHA。按项目规则、安装版 Next 16.3.3 generateMetadata、sitemap 和 JSON-LD 指南；Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。未连接生产、实付或外发邮件，未验证外部抓取、图片网络、边缘缓存和超大目录分片负载。
