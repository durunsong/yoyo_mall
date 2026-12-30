# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#73 补齐首页三类模块的前台展示](https://github.com/durunsong/yoyo_mall/issues/73) · `main` · C2（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C2`

## Context

后台可添加促销横幅、品牌展示和内容卡片，但提示前台暂不展示；读取器重点处理轮播、分类与商品区。见[提案](proposal.md)及[行为契约](specs/homepage-module-rendering/spec.md)。

- 入口与影响面：/admin/home-config、/api/admin/home-config、/api/home-config、src/lib/server/storefront-home.ts、src/components/home/home-page-client.tsx。
- 直接前置：[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。
- 已合入的复用基线：[publish-configured-storefront-home](../../publish-configured-storefront-home/proposal.md)（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）、[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 六类首页模块编排。补齐三类模块配置校验、翻译、排序、启停、图片及跳转解析；已有轮播、分类和商品模块同一编排顺序。按市场过滤不适用目标，未支持类型不提供添加按钮。

**Non-Goals:** 保留历史 JSON、禁用内容与手选去重；不自动上线旧样例模块，旧未渲染项需运营确认。

## Decisions

1. 扩展 homePlan 的有序解析结果，让促销横幅、品牌展示、内容卡片和原三类共享稳定顺序。
2. 预览和访客界面复用类型校验、市场可售过滤与安全跳转，沿用 shelves 的手选去重行为。
3. 新渲染器可能意外公开旧样例，因此对未确认旧类型默认不展示，不因单模块错误丢整页。

## Risks / Trade-offs

- [新渲染器可能意外公开旧样例] → 以「注入损坏图片、未知类型、坏跳转和禁售目标」验证：坏图、无效链接、禁售目标和未知类型安全降级，不影响相邻模块。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

后台将六类模块交错排序，新增双语横幅、品牌与卡片，预览后生效；拖动、禁用、删除一个引用目标并刷新首页。

### Acceptance Criteria

1. 两语桌面与手机按后台顺序显示且点击到正确商品或分类，不出现空壳。
2. 坏图、无效链接、禁售目标和未知类型安全降级，不影响相邻模块。
3. 旧配置与手选商品顺序不变，禁用不删除内容，未确认旧模块不会突然公开。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
