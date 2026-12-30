# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#87 维护客户分组与订阅受众](https://github.com/durunsong/yoyo_mall/issues/87) · `main` · E6（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E6`

## Context

后台已能管理用户与订阅者；收件人筛选需要把客户分组、语言偏好与订阅状态分开。见[提案](proposal.md)及[行为契约](specs/marketing-audiences/spec.md)。

- 入口与影响面：/admin/users、/admin/newsletter、/api/admin/newsletter/subscribers、/api/admin/email/recipients、NewsletterSubscriber、UserProfile。
- 直接前置：[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)、[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)。
- 已合入的复用基线：[stabilize-account-settings-rendering](../2026-12-29-stabilize-account-settings-rendering/proposal.md)（[#10](https://github.com/durunsong/yoyo_mall/issues/10)）、[track-shopping-funnel](../../track-shopping-funnel/proposal.md)（[#26](https://github.com/durunsong/yoyo_mall/issues/26)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 客户分组与订阅许可。按明确维护的标签、语言和市场筛选客户并预览受众，区分会员和订阅者；保存可复用分组。发送前按真实订阅状态求交并去重，记录授权操作与受众数量。

**Non-Goals:** 有账号不代表同意营销；不推断敏感标签，不把停用、未验证或退订者重新加入，不在本项发信。

## Decisions

1. 将显式标签、偏好与订阅许可分开存取，分组保存筛选条件而非永久获准的名单。
2. 预览和发送前共用订阅求交与地址去重，空条件不扩大选择，记录授权操作和计数。
3. 把会员当订阅者会误发，因此排除未验证、停用和退订记录，名单只向授权角色开放。

## Risks / Trade-offs

- [把会员当订阅者会误发] → 以「修改标签，预览只有会员、未验证者和空组」验证：修改标签不改变同意状态，旧订阅记录仍可用；空组不可误选全体。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

准备重复邮箱、已订阅、待验证、退订及只有会员身份的样本，按市场和标签分组，变更订阅状态后重新预览。

### Acceptance Criteria

1. 名单和分组计数可复算，同一合法收件地址仅一次；退订即时排除。
2. 修改标签不改变同意状态，旧订阅记录仍可用；空组不可误选全体。
3. 无权限不可查看或导出，操作日志无原始收件明细。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
