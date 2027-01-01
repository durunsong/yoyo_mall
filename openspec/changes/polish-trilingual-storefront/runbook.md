# 三语演示商城：数据操作与验收

推送代码、构建和启动均不会运行数据脚本。历史轮播链接在展示时规范化，在后台下次保存时去掉语言前缀。不要直接批量改写原始链接，以免影响已审核文案的版本绑定。

## 准备

仅在授权的演示库上执行，先备份并暂停并发编辑。空的隔离库用 `pnpm run db:migrate:deploy` 初始化，不能只用 `prisma db push`：`20261230002800_catalog_paths` 还创建了路径保留触发器。需已配置中、英、日语言目录及已发布语言包，且其余必填译文已通过审核。脚本不安装语言包，也不把无关文案自动标记为已核验。

## 仅修复搜索

```sh
pnpm exec tsx scripts/polish-storefront.ts --search-only --dry-run
```

旧的关键词推荐改为普通热词，保留已有条目的 ID、目标、顺序、市场、有效推荐及启停状态。没有条目时才初始化四组演示词。已存在的中英文标签、别名和占位符应与审核稿一致。如与内置样例不符，使用 `--prompt-copy` 从标准输入提供完整审核稿（以下为单条格式示例，三列分别是中、英、日）：

```sh
pnpm exec tsx scripts/polish-storefront.ts --search-only --dry-run --prompt-copy <<'JSON'
{"placeholder":["搜索","Search","検索"],"terms":[[["手机","Phones","スマートフォン"],["手机","phones,phone","スマートフォン,スマホ"]]]}
JSON
```

关键词的各语别名应包含对应标签，点击后才会使用该语言回显并映射原目标。非热词的商品和分类推荐不使用别名。检查每个市场是否至少有一条可见热词。审核稿不得包含顾客信息。

## 商品与优惠

以下 slug 和市场只来自隔离测试，必须按实际商品重新核对。完整模式也修复搜索，支持同一个 `--prompt-copy` 参数。

```sh
pnpm exec tsx scripts/polish-storefront.ts --dry-run \
  --phone phone --shoes shoes --serum calm-serum-30 --care care --market US \
  --deals phone,shoes,calm-serum-30,computers,fashion,bags,perfume
```

- 仅适用于 20 款已上架的 USD 演示商品，另加脚本新增的 `sage-body-wash`。保留明确选定的 6–8 款有效划线价，清空其余划线价。商品和价格须经运营确认，不能把演示库存或评价引入真实交易环境。
- 手机两色、鞋 EU 39/40、精华 30/50 ml；第二个 SKU 相对原价分别增加 5、0、9 USD。库存整数按向上、向下取半，父库存归零。存在市场专价或禁售、预留、购物车、历史订单、路径冲突或其他不兼容数据时拒绝拆分。新增沐浴露 250/500 ml 定价 12/18 USD，演示库存 23/22；两张图、三语 alt 和一条明确标为 Demo、非验证购买的评价。
- **默认不修改优惠券。** 当前结算代码使用 `promotion.products` 确定适用商品。只有明确批准把未使用、有效的九折券 WELCOME10 限定到所选市场、USD 及上述促销品后，才在预演和应用命令中同时追加 `--scope-welcome10`。原来没有开始时间时使用创建时间；不延长到期时间，不改门槛、用量和折扣值。不同的现有活动不会被覆盖。

## 应用、复查和回退

1. 先确认 `Dry run rolled back`、商品清单、库存、券范围和两语覆盖数。预演在可串行化事务里执行后回滚，并非只读查询。出现冲突先处理，不自动重试。
2. 仅在批准后将原命令中的 `--dry-run` 改为 `--apply`，其他参数和审核稿不变。任何未发布必填译文或写入失败都会回滚。重复预演应无库存拆分、无新增翻译。已提交的数据如需回退，停止写入后从操作前备份恢复；回退代码不恢复数据库。
3. 独立 CLI 不在 Next 请求上下文中，无法主动刷新运行中实例的缓存。等待 30 秒后触发重新加载并复查，或按部署流程清理所有实例的公共缓存。核对三语首页 CTA、热词点击、规格价格库存与加购、已选市场的 `/deals`、`/sitemap.xml` 互链，并以授权身份检查 `/api/admin/translations?locale=en-US` 和 `?locale=ja-JP` 的必填项均为 `published`。

<details>
<summary>本次变更文件清单（相对仓库根目录）</summary>

```text
eslint.config.mjs
openspec/changes/polish-trilingual-storefront/design.md
openspec/changes/polish-trilingual-storefront/proposal.md
openspec/changes/polish-trilingual-storefront/runbook.md
openspec/changes/polish-trilingual-storefront/specs/storefront/spec.md
openspec/changes/polish-trilingual-storefront/tasks.md
package.json
public/demo/body-wash-bottle.webp
public/demo/body-wash-pump.webp
scripts/polish-storefront.ts
scripts/storefront-copy.ts
scripts/storefront-demo.test.ts
scripts/storefront-demo.ts
src/app/api/admin/campaign-copy/route.ts
src/app/api/admin/catalog-translations/route.ts
src/app/api/admin/footer-contacts/[id]/route.ts
src/app/api/admin/footer-contacts/route.ts
src/app/api/admin/footer-links/[id]/route.ts
src/app/api/admin/footer-links/route.ts
src/app/api/admin/footer-sections/[id]/route.ts
src/app/api/admin/footer-sections/route.ts
src/app/api/admin/footer-socials/[id]/route.ts
src/app/api/admin/footer-socials/route.ts
src/app/api/admin/home-banners/route.test.ts
src/app/api/admin/home-banners/route.ts
src/app/api/admin/home-config/releases/route.ts
src/app/api/admin/landed-cost/route.ts
src/app/api/admin/sales-markets/route.ts
src/app/api/admin/search-prompts/route.ts
src/app/api/admin/service-releases/route.ts
src/app/api/admin/settings/language-packs/route.ts
src/app/api/admin/settings/route.ts
src/app/api/admin/shipping-lanes/route.ts
src/app/api/admin/store-pages/route.ts
src/app/api/admin/translations/product-release/route.ts
src/app/api/announcements/[id]/route.ts
src/app/api/announcements/route.ts
src/app/api/cart/cart.integration.test.ts
src/app/api/categories/[id]/route.ts
src/app/api/categories/route.ts
src/app/api/footer-config/route.ts
src/app/api/home-banners/route.ts
src/app/deals/market-offers.tsx
src/app/layout.tsx
src/app/products/[id]/page.tsx
src/app/sitemap.ts
src/components/home/home-page-client.test.tsx
src/components/home/home-page-client.tsx
src/components/home/home-skeleton.tsx
src/components/layout/floating-toolbar.tsx
src/components/seo/seo-metadata.test.ts
src/lib/i18n/catalog-links.test.ts
src/lib/i18n/locale.ts
src/lib/products/prompts.test.ts
src/lib/products/prompts.ts
src/lib/server/audit-route.ts
src/lib/server/campaign.ts
src/lib/server/categories.test.ts
src/lib/server/categories.ts
src/lib/server/home-content.ts
src/lib/server/products.ts
src/lib/server/prompt-copy.ts
src/lib/server/public-cache.test.ts
src/lib/server/public-cache.ts
src/lib/server/public-index.test.ts
src/lib/server/public-index.ts
src/lib/server/revalidate.ts
src/lib/server/search-prompts.ts
src/lib/server/store-pages.ts
src/lib/server/storefront-home.ts
src/lib/server/system-settings.ts
src/lib/server/translation-publish.ts
src/lib/server/translation-refresh.ts
src/lib/server/translations.ts
```
</details>
