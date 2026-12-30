# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#84 让语言化商品与分类链接可分享](https://github.com/durunsong/yoyo_mall/issues/84) · `main` · E3（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E3`

直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/localized-catalog-routing/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 语言化路径与旧链接解析

- [x] 1.1 编写最小失败用例：把带筛选及规格的英文链接分享给中文偏好用户后切语。执行并确认失败原因是尚未满足「保证分享链接携带语言并定位同一公开资源，旧链接仍可解析且不改变交易市场」，不是环境或样本异常。
- [x] 1.2 按语种、资源类型和稳定 ID 生成规范 slug 路径，保留历史别名并拒绝冲突。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：不改支付回跳、账户、后台或 API 地址；URL 语言不重设交易市场，避免重定向环和预取污染。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 统一代理和导航的解析顺序，旧 ID 与 lang 保留合法筛选及规格；明确区分未知资源与临时错误。补齐该入口的集成测试并运行，逐项核对 AC1：分享链接首屏语言正确，指向同一资源；切语保留合法参数、规格和购物车。
- [x] 2.2 针对「预取写偏好会改变其他标签页」落实以下保护：仅显式选择可持久化，支付与账户路由保持原处理。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：访问历史 ID、旧别名、无效语言、下架商品并模拟临时读取失败。断言：旧入口到有效页面无环；别名冲突不可保存，未知或下架返回 404、暂时性读取失败 503。
- [x] 2.4 编写并运行 AC3：预取另一语种后打开账户和支付结果旧地址。断言：预取不改用户偏好；账户和支付回跳旧链接回归通过。
- [x] 2.5 补充并运行「语言链接不重设市场」回归：从已有交易偏好的浏览器打开另一语种的商品或分类链接。预期：按链接语言展示同一公开资源，保留已确认市场、交易币与购物车，不能因预取改变偏好。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：从 /en-US 进入列表筛选及规格页，复制链接到中文偏好浏览器；访问旧 /products/[id]?lang=zh-CN、旧 slug、无效语言和下架商品。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest indexing locale catalog`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
