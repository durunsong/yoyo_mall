# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#61 翻译首页与商详运营配置](https://github.com/durunsong/yoyo_mall/issues/61) · `main` · A5（一期 · 动态内容双语化） · `YO-MARKETS-V1-A5`

## Context

首页商品区标题为单字段，前台还特判「精选商品」；商详分享、推荐、评价标题及公告是运营文案。见[提案](proposal.md)及[行为契约](specs/merchandising-translations/spec.md)。

- 入口与影响面：/admin/home-config、/admin/home-config/banners、/admin/settings、HomeConfig.modules、HomeBanner、Announcement、src/lib/server/storefront-home.ts、src/components/home/home-page-client.tsx。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[publish-configured-storefront-home](../../publish-configured-storefront-home/proposal.md)（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）、[unify-published-product-reviews](../../unify-published-product-reviews/proposal.md)（[#15](https://github.com/durunsong/yoyo_mall/issues/15)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 首页与商详运营翻译。模块用稳定标识和 translations 保存标题、副标题、按钮、公告、品牌介绍、分享及评价推荐文案；支持各语种 Banner 图片和 alt，后台按语言预览，保存后更新相关页面。

**Non-Goals:** 沿用旧 JSON、原始图片、排序、开关及商品 ID；不以中文字符串推断模块类型；三类未渲染模块由第三期补。

## Decisions

1. 给旧模块补稳定标识，按模块与语种合并 translations，保留未知字段与图片引用。
2. 让 homePlan、公告和详情弹层消费同源预览与发布值，复用 safeHomeUrl 校验目标并刷新受影响页面。
3. 数组下标随拖动变化，因此持久化 ID 后再编辑，缺图只退回可用原图。

## Risks / Trade-offs

- [数组下标随拖动变化] → 以「载入旧模块、缺语言图片或含坏链接的草稿」验证：旧模块无翻译仍可显示；图片无对应版本采用可用原图或隐藏，坏链接不可发布。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

配置「本周精选 / Weekly Picks」、双语公告、两张不同文字横幅及分享标题；访问首页和 /products/[id]，切换语言，拖动模块后再保存。

### Acceptance Criteria

1. 自定义标题、公告、图、替代文本及分享弹层随语言变化，顺序变化不串译文。
2. 旧模块无翻译仍可显示；图片无对应版本采用可用原图或隐藏，坏链接不可发布。
3. 禁用后公开页同步消失，编辑单语不覆盖其他语言，失败可重试。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
