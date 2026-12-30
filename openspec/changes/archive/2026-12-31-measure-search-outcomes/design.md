# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#83 统计热词与无结果搜索](https://github.com/durunsong/yoyo_mall/issues/83) · `main` · E2（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E2`

## Context

已有购买漏斗和统计开关，缺少按搜索词定位无结果和后续点击的运营视图。见[提案](proposal.md)及[行为契约](specs/search-outcome-analytics/spec.md)。

- 入口与影响面：/api/shopping-events、src/lib/server/funnel.ts、/admin/analytics、/api/admin/analytics、后台搜索管理。
- 直接前置：[E1 #82 extend-market-search-discovery](../2026-12-31-extend-market-search-discovery/proposal.md)。
- 已合入的复用基线：[reconcile-commerce-analytics](../../reconcile-commerce-analytics/proposal.md)（[#25](https://github.com/durunsong/yoyo_mall/issues/25)）、[track-shopping-funnel](../../track-shopping-funnel/proposal.md)（[#26](https://github.com/durunsong/yoyo_mall/issues/26)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 搜索统计与隐私。记录明确提交、命中数和结果点击；按语言、市场、时段聚合热词、无结果次数与占比，给出分母和跳转热搜配置入口。先脱敏排除疑似个人信息，沿用同意、开关和去重规则。

**Non-Goals:** 不记录逐键输入或原始敏感内容；统计故障不能阻塞检索，历史缺数据不补造。

## Decisions

1. 在明确提交成功后记录去重事件、有效命中数与点击，采集前检查授权并排除敏感输入。
2. 按市场、语言和时间聚合，零结果率以有效提交数为分母；从明细跳转同义词维护并重查。
3. 逐键采集会泄露输入且虚增分母，因此只计有效提交，统计异常独立处理。

## Risks / Trade-offs

- [逐键采集会泄露输入且虚增分母] → 以「仅触发联想、拒绝统计、提交疑似个人信息或模拟检索失败」验证：自动联想、失败请求、拒绝跟踪和敏感词不进入可见词榜；无数据不除零。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

开启隔离统计，提交两次有效检索和一次空结果，重放同一事件；再拒绝跟踪、输入含个人信息样本并模拟服务失败。

### Acceptance Criteria

1. 受控样例共 3 次、无结果 1 次，刷新重放不增计，分市场可还原。
2. 自动联想、失败请求、拒绝跟踪和敏感词不进入可见词榜；无数据不除零。
3. 可从零结果定位补充同义词后重查，历史查询结果不被改写，统计停用不影响购物。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
