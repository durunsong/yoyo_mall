# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#78 审计后台敏感操作与管理权限](https://github.com/durunsong/yoyo_mall/issues/78) · `main` · C7（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C7`

## Why

有后台角色及订单动作记录，新增发布、价格和批量维护需要跨模块统一追踪。

## What Changes

- 提供管理员权限检查与操作查询入口；复用现有角色能力，按动作记录操作者、时间、对象、变更摘要、结果和关联版本。覆盖语言发布、定价、装修、导入、售后与权限变更。
- 范围边界：不提升既有角色权限，不假设新的组织层级。日志不能记录密钥、完整地址、收件人或支付信息；既有订单动作保留。

## Capabilities

### New Capabilities

- `admin-operation-audit`：敏感操作授权与审计，见[行为与场景](specs/admin-operation-audit/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/users、/admin/settings、src/proxy.ts、/api/admin/settings、/api/admin/orders/[id]、UserRole、OrderAction。
- 直接前置：[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
