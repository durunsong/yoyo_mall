# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#78 审计后台敏感操作与管理权限](https://github.com/durunsong/yoyo_mall/issues/78) · `main` · C7（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C7`

## Context

有后台角色及订单动作记录，新增发布、价格和批量维护需要跨模块统一追踪。见[提案](proposal.md)及[行为契约](specs/admin-operation-audit/spec.md)。

- 入口与影响面：/admin/users、/admin/settings、src/proxy.ts、/api/admin/settings、/api/admin/orders/[id]、UserRole、OrderAction。
- 直接前置：[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。
- 已合入的复用基线：[enforce-order-fulfillment-actions](../../enforce-order-fulfillment-actions/proposal.md)（[#24](https://github.com/durunsong/yoyo_mall/issues/24)）、[reconcile-commerce-analytics](../../reconcile-commerce-analytics/proposal.md)（[#25](https://github.com/durunsong/yoyo_mall/issues/25)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 敏感操作授权与审计。提供管理员权限检查与操作查询入口；复用现有角色能力，按动作记录操作者、时间、对象、变更摘要、结果和关联版本。覆盖语言发布、定价、装修、导入、售后与权限变更。

**Non-Goals:** 不提升既有角色权限，不假设新的组织层级。日志不能记录密钥、完整地址、收件人或支付信息；既有订单动作保留。

## Decisions

1. 以既有角色和业务动作校验每次请求，接入语言、定价、装修、批量、权限及售后入口。
2. 在本地变更事务内关联审计摘要与版本，拒绝记录独立保存；外部操作先记可核对的业务键再执行。
3. 事后补日志可能留下无主动作，因此审计不可用时拒绝新增敏感写入，已发生的外部结果按原操作对账。

## Risks / Trade-offs

- [事后补日志可能留下无主动作] → 以「按对象查询成功、失败、拒绝和历史订单动作」验证：可从记录定位对应版本或业务操作，失败与成功分开，历史动作仍可读。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

以不同已有角色通过菜单和直达 API 尝试修改汇率、发布首页、导出和退款，按对象查询成功与拒绝记录。

### Acceptance Criteria

1. 界面与服务端授权一致，权限变更后旧会话不能继续执行已撤销动作。
2. 可从记录定位对应版本或业务操作，失败与成功分开，历史动作仍可读。
3. 重复请求不制造第二笔业务变更，审计写入失败不产生不可追踪的新敏感写入；外部已发生动作可对账。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
