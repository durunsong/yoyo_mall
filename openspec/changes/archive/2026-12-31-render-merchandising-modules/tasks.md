# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#73 补齐首页三类模块的前台展示](https://github.com/durunsong/yoyo_mall/issues/73) · `main` · C2（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C2`

直接前置：[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/homepage-module-rendering/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 六类首页模块编排

- [x] 1.1 编写最小失败用例：双语交错编排六类模块并逐条点击。执行并确认失败原因是尚未满足「按运营确认的顺序和目标市场展示六类有效首页模块，单个无效模块不得阻断其他内容」，不是环境或样本异常。
- [x] 1.2 扩展 homePlan 的有序解析结果，让促销横幅、品牌展示、内容卡片和原三类共享稳定顺序。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：保留历史 JSON、禁用内容与手选去重；不自动上线旧样例模块，旧未渲染项需运营确认。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 预览和访客界面复用类型校验、市场可售过滤与安全跳转，沿用 shelves 的手选去重行为。补齐该入口的集成测试并运行，逐项核对 AC1：两语桌面与手机按后台顺序显示且点击到正确商品或分类，不出现空壳。
- [x] 2.2 针对「新渲染器可能意外公开旧样例」落实以下保护：对未确认旧类型默认不展示，不因单模块错误丢整页。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：注入损坏图片、未知类型、坏跳转和禁售目标。断言：坏图、无效链接、禁售目标和未知类型安全降级，不影响相邻模块。
- [x] 2.4 编写并运行 AC3：读取旧样例、拖动并禁用手选区再恢复。断言：旧配置与手选商品顺序不变，禁用不删除内容，未确认旧模块不会突然公开。
- [x] 2.5 补充并运行「原三类与新增三类共存」回归：将轮播、分类、商品区与促销横幅、品牌展示、内容卡片交错排序后发布。预期：六类均受开关、顺序、语言和市场约束，手选商品不重复，失效项不产生空区块。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：后台将六类模块交错排序，新增双语横幅、品牌与卡片，预览后生效；拖动、禁用、删除一个引用目标并刷新首页。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest home visibility`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
