# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#8 让首页优先展示真实商品和运营配置](https://github.com/durunsong/yoyo_mall/issues/8) · `main` / A · `YO-SHOP-29a464d-06`

**入口、数据与操作**：运营从 /admin/home-config 及 banners 发布、替换、停用首图和精选；准备 3 个分类、4 件商品，再分别模拟无商品、坏图、查询超时。桌面与 390×844 查看英文及中文首页。

**代码边界**：src/app/[locale]/page.tsx、src/components/home/home-page-client.tsx、src/lib/server/{products,categories}.ts、/admin/home-config、/api/home-config、/api/home-banners。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让运营已发布的主图、精选与真实可售商品在首页前两屏可见，少量数据和空库都不依赖虚构内容。

**Non-Goals:** 页面搭建器、预设品牌品类或未经证实的营销数字。

## Decisions

1. **首屏发布**：读取 HomeConfig.modules 和排序后的有效 HomeBanner，复用前后台配置接口与商品查询并刷新相关缓存，不另建配置中心。

2. **真实货架**：精选按运营选择过滤在售商品，新品依据已确认的上架信息，缺依据收起；跨模块按商品去重，不用最新代替畅销。

3. **小屏与异常**：把商品区提前，改为内容自适应高度并保留键盘入口；从查询层区分加载、空和错误，避免空数组被当作持续加载。

## Risks / Trade-offs

缓存可能继续显示下线内容 → 验证发布失效路径，配置只做向后兼容读取，异常时隐藏无依据模块并可恢复上一版有效配置。

## Verification

扩展 home-banners 和 catalog-fallback 测试，检查桌面和 320、390×844、430 宽双语首屏、键盘焦点、图片替代及配置发布前后结果。

验收依据（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）：

- **AC1** 首屏可见主推实物，第二屏内可点商品并看到价格；320/390/430 宽不裁字，主入口和图文替代信息可用。
- **AC2** 只有 3 个分类就显示 3 个，不补虚构数量、折扣、满意度或时效；少量商品不重复分组。
- **AC3** 发布和下线在前台生效；加载骨架会结束，空库给可选去处，查询失败可重试且不伪造数据。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
