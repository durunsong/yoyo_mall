# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#139 A3 让新语言链接和搜索索引自动生效](https://github.com/durunsong/yoyo_mall/issues/139) · `YO-L10N-V1-A3` · `main`

## Context

代理和切换路径使用 en-US|zh-CN 正则，`src/app/en-US` 与 `zh-CN` 有平行路由，新增语言不能只改目录。

改动入口与消费方：`src/proxy.ts`、`src/app/[locale]`、现有商品/分类/页面/活动路由、`src/lib/i18n/locale.ts`、语言切换、metadata、sitemap、`tests/e2e/catalog-links.cjs` 与 `localized-index.cjs`。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#138 A2](https://github.com/durunsong/yoyo_mall/issues/138) `publish-runtime-language-packs`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 根据已发布语言解析公共链接，切语时保持资源和交易上下文，对无效地址沿用既有错误与回退规则。契约：[localized-catalog-routing](specs/localized-catalog-routing/spec.md)、[localized-search-indexing](specs/localized-search-indexing/spec.md)。

**非目标与兼容：** 保留原有中英、无前缀、ID、slug、旧 lang 参数和私有路径行为；不新增每语种路由副本，不索引预览、草稿或不可售资源。目录搜索匹配由 E1 负责。

## Decisions

让代理、链接构造和页面共享解析结果，保留旧入口作兼容别名而非复制下一套页面。仅对商城公开资源解析语言前缀；预取不得写偏好。索引复用同一可见性结果。

按发布目录解析和生成语言化路径，复用内容页与稳定资源标识。路径优先、再取用户偏好和默认，切换保留搜索、筛选和页面上下文；按可公开的有效译文生成 canonical、hreflang、分享卡及站点地图。

## Risks / Trade-offs

通配路由吞掉后台或错误资源 → 优先保留 API、后台、静态及私有路径；未知或下架沿用 404，临时读取失败保留 503。

## Migration Plan

先对比新旧链接解析和跳转链，再开启动态路径。回退时撤下新语种公开入口和索引，保留原中英链接及 ID 解析。

## Verification

- **真实入口：** `/en-US/products`、`/products?lang=zh-CN`、分类、`/pages/{slug}`、`/deals`、`/sitemap.xml`，新增 `/{locale}/products/{slug}`。
- **前置数据：** 已发布中英及日语包、法语草稿，同一可售商品带旧 ID 链接、日语标题、分类及筛选词。
- **操作：** 从旧链接切日语，复制商品链接到匿名窗口；刷新、后退，检查首屏和元数据，再停用日语并访问原链接。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only indexing locale catalog`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 查询参数未丢，目标商品和选中规格不变，URL、html lang、SSR 与客户端一致；切语言不改市场、地址或交易币。
- **AC2** 公开索引仅列符合条件的版本；停用后按已有回退或不可用规则处理，无循环跳转；未知语言路径和下架资源不能返回可索引的虚假页面。
- **AC3** 回归老链接、登录回跳、私有页面与后台路由，直接访问和客户端切换均无翻译外呼。
