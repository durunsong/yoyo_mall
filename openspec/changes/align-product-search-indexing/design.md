# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#16 让商品分享和搜索索引指向有效页面](https://github.com/durunsong/yoyo_mall/issues/16) · `main` / B · `YO-SHOP-29a464d-14`

**入口、数据与操作**：准备两条已发布、一个下架和一个不存在商品，访问中英文详情、/sitemap.xml 与 /robots.txt；模拟目录查询故障，检查实际 HTTP 与页面 head。

**代码边界**：src/app/{layout.tsx,robots.ts,sitemap.ts}、src/app/products/[id]/page.tsx、src/components/seo/seo-metadata.tsx、src/lib/server/products.ts。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让可分享商品链接和搜索索引只指向有效公开内容，并让页面标题、规范地址、语言和在售状态相互一致。

**Non-Goals:** 排名保证、批量营销页、另起一套商品路由。

## Decisions

1. **商品分享**：从同一已发布商品查询生成页面和元信息，复用现有 SEO 工具及 #6 可访问语言入口，不为不存在的路径生成替代链接。

2. **公开索引**：让布局、robots 和 sitemap 使用同一站点来源与公开范围，过滤动态失效记录并排除私有和交易页。

3. **下架与临时异常**：让 getProductDetail 区分确定无记录与服务失败，前者进入未找到响应，后者走可恢复错误路径，不把异常转换为 null。

## Risks / Trade-offs

错误缓存会把短暂故障变成永久下架 → 区分不存在和查询异常，不缓存故障结果，保留可访问的旧 ID 入口；异常时撤下未核实的结构化字段。

## Verification

回归商品查询和 catalog-fallback，启动隔离构建后检查两语言的实际 HTTP 状态、head、结构化数据、sitemap.xml 和 robots.txt。

验收依据（[#16](https://github.com/durunsong/yoyo_mall/issues/16)）：

- **AC1** 不同商品标题和规范地址可区分，币种、库存与可见信息一致，未核实的评分不输出。
- **AC2** 站点地图只含有效公开入口，账户、车、支付和下架内容不列入；旧有效链接不丢商品。
- **AC3** 不存在、下架不作为在售详情返回；临时数据源故障有重试，不被缓存成永久下架。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
