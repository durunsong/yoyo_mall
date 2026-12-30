# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#85 统一多语言索引与商品分享卡](https://github.com/durunsong/yoyo_mall/issues/85) · `main` · E4（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E4`

直接前置：[E3 #84 enable-localized-catalog-links](../2026-12-31-enable-localized-catalog-links/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[D3 #81 review-translation-releases](../2026-12-31-review-translation-releases/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/localized-search-indexing/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 多语言索引与公开分享卡

- [x] 1.1 编写最小失败用例：无偏好访问双语商品、分类、内容页与站点地图。执行并确认失败原因是尚未满足「使已发布页面的规范地址、替代语言、分享卡和可索引价格与公开页面一致」，不是环境或样本异常。
- [x] 1.2 用 E3 规范路径与 D3 发布结果构造可索引语言集合，统一 sitemap、canonical 和互指链接。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：不索引草稿、预览、私有页、筛选组合或仅个人可见的定价，不承诺排名。无稳定公开价格不伪造 Offer。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 页面与分享卡共用公开市场投影，按公开的 B5 价格生成结构化数据；撤回和下架触发失效。补齐该入口的集成测试并运行，逐项核对 AC1：标题、图片、语言与首屏一致，规范地址唯一、替代链接互指且返回有效页面。
- [x] 2.2 针对「以私人偏好生成公开价格会串缓存」落实以下保护：无稳定公开报价不输出 Offer，预览和故障页不索引。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：解析商品结构化数据并切换公开市场和私人偏好。断言：结构化数据解析通过，价格、币种、可售性与公开页面一致，无跨市场缓存污染。
- [x] 2.4 编写并运行 AC3：撤回英文、下架商品并访问旧址、草稿和故障页面。断言：停用译文和下架页面移出索引，旧址指向有效规范页，私有、草稿与故障页面不索引。
- [x] 2.5 补充并运行「没有稳定公开价格」回归：仅登录用户有可见的定价，匿名访问可索引商品页。预期：不公开私人报价或虚构商品报价，草稿、预览和筛选组合不进入站点地图。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：为双语商品、分类和内容页配置不同 SEO 与图片，无偏好访问 HTML 及 /sitemap.xml，随后撤回一语和下架商品。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest indexing visibility`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
