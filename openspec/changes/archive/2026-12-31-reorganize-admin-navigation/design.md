# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#72 重组后台工作台与功能导航](https://github.com/durunsong/yoyo_mall/issues/72) · `main` · C1（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C1`

## Context

后台商品、订单、首页、Footer、邮件等平铺，后台检索与新菜单需要同一入口表。见[提案](proposal.md)及[行为契约](specs/admin-navigation/spec.md)。

- 入口与影响面：/admin/dashboard、src/components/admin/{admin-layout,admin-search}.tsx、/api/admin/search、src/proxy.ts。
- 规划时导航本身可独立开始；真实翻译入口尚不在 main，实际联调和合并须先包含 [A2 #96](https://github.com/durunsong/yoyo_mall/pull/96)，复用商品翻译编辑器，不新增空页。
- 已合入的复用基线：[publish-configured-storefront-home](../../publish-configured-storefront-home/proposal.md)（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）、[stabilize-account-settings-rendering](../2026-12-29-stabilize-account-settings-rendering/proposal.md)（[#10](https://github.com/durunsong/yoyo_mall/issues/10)）、[enforce-order-fulfillment-actions](../../enforce-order-fulfillment-actions/proposal.md)（[#24](https://github.com/durunsong/yoyo_mall/issues/24)）、[reconcile-commerce-analytics](../../reconcile-commerce-analytics/proposal.md)（[#25](https://github.com/durunsong/yoyo_mall/issues/25)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 后台导航、权限与待办。按工作台、商品、订单、客户、营销、店铺装修、国际化、数据、系统分组；现有路由原地归类，新页按实际可用性注册。工作台将异常与待办链接到对应筛选结果；管理入口、面包屑、检索、移动抽屉共用权限。

**Non-Goals:** 保留旧链接及原有角色边界；不为目标菜单制造空页或开放权限，后续新页由所属项接入。

## Decisions

1. 对已有路由登记分组、标题、权限与可用状态，菜单、面包屑和后台检索共享入口表。
2. 工作台按同源筛选条件生成计数和深链接，保留旧路由，服务端对页面和 API 分别鉴权。
3. 只隐藏菜单仍可能暴露数据，因此查询前过滤权限，查询失败与零条结果分别展示。

## Risks / Trade-offs

- [只隐藏菜单仍可能暴露数据] → 以「访客和普通账号分别访问受限菜单、搜索、页面和接口」验证：不可用功能隐藏，未授权访问不能通过菜单、搜索、直接 URL 或 API 获得数据。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先用原入口和旧数据做对照，再小范围启用新读路径。回退时停用新入口并清理对应缓存，保留原有 URL、偏好和业务记录；不能绕过可见性、报价或授权校验。

## Verification

以管理员从工作台进入待处理订单、商品、旧首页配置及翻译入口，再以普通用户和未登录态直达原地址。

### Acceptance Criteria

1. 可见入口均可达，旧收藏链接与返回路径有效，待办数字和筛选结果同源。
2. 不可用功能隐藏，未授权访问不能通过菜单、搜索、直接 URL 或 API 获得数据。
3. 手机、键盘折叠与深链接高亮一致；接口失败可重试而不是显示零待办。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
