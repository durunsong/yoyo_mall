# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#72 重组后台工作台与功能导航](https://github.com/durunsong/yoyo_mall/issues/72) · `main` · C1（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C1`

## Why

后台商品、订单、首页、Footer、邮件等平铺，后台检索与新菜单需要同一入口表。

## What Changes

- 按工作台、商品、订单、客户、营销、店铺装修、国际化、数据、系统分组；现有路由原地归类，新页按实际可用性注册。工作台将异常与待办链接到对应筛选结果；管理入口、面包屑、检索、移动抽屉共用权限。
- 范围边界：保留旧链接及原有角色边界；不为目标菜单制造空页或开放权限，后续新页由所属项接入。

## Capabilities

### New Capabilities

- `admin-navigation`：后台导航、权限与待办，见[行为与场景](specs/admin-navigation/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/dashboard、src/components/admin/{admin-layout,admin-search}.tsx、/api/admin/search、src/proxy.ts。
- 直接前置：无，可从 main 基线独立开始。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
