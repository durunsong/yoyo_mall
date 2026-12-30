# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#74 按市场预览定时发布并恢复装修版本](https://github.com/durunsong/yoyo_mall/issues/74) · `main` · C3（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C3`

## Context

已有保存和首页预览，缺少隔离草稿、市场投放、定时生效与版本恢复的一致流程。见[提案](proposal.md)及[行为契约](specs/market-home-releases/spec.md)。

- 入口与影响面：/admin/home-config、/admin/home-config/banners、HomeConfig、HomeBanner、src/lib/server/{storefront-home,revalidate}.ts。
- 直接前置：[C2 #73 render-merchandising-modules](../2026-12-31-render-merchandising-modules/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)。
- 已合入的复用基线：[publish-configured-storefront-home](../../publish-configured-storefront-home/proposal.md)（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）、[publish-store-service-information](../../publish-store-service-information/proposal.md)（[#9](https://github.com/durunsong/yoyo_mall/issues/9)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 定时投放与版本恢复。将已验证模块、图片引用与目标市场保存为版本；草稿与线上隔离，预览可切市场、语言、手机和桌面。展示时区，按生效区间选择唯一版本，冲突时阻止发布；切换后失效对应缓存，恢复创建新版本。

**Non-Goals:** 兼容历史已生效配置作为初始版；预览仅授权可见且不索引。无指定市场内容沿用已发布通用版本，禁售规则仍有效。

## Decisions

1. 保存独立草稿、目标市场、时区及生效区间，对同范围竞争版本做事务冲突检查。
2. 按市场特定版优先、已发布通用版兜底解析；预览隔离缓存，生效、到期和恢复均刷新受影响市场。
3. 定时任务重跑或缓存跨边界会错投，因此按发布版本幂等，读取时也复核有效时段。

## Risks / Trade-offs

- [定时任务重跑或缓存跨边界会错投] → 以「重放发布并提交重叠时段、旧稿和缺图版本」验证：定时重放不二次发布，时段冲突、并发旧稿、缺素材阻止覆盖线上版。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

已有通用首页，新增只给市场甲的双语活动，比较两种宽度预览，模拟发布前、边界和到期后访问两个市场，再恢复旧版。

### Acceptance Criteria

1. 草稿不污染访客，目标时段仅甲可见，乙不变；预览和实际展示内容一致。
2. 定时重放不二次发布，时段冲突、并发旧稿、缺素材阻止覆盖线上版。
3. 版本及操作人可追溯；恢复后缓存一致，无权限预览和爬虫不可读取草稿。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
