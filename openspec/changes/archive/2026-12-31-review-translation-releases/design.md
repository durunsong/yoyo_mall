# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#81 审核发布并恢复翻译版本](https://github.com/durunsong/yoyo_mall/issues/81) · `main` · D3（四期 · AI 翻译与审核） · `YO-MARKETS-V1-D3`

## Context

已有单页保存和政策审批边界，AI 与人工批次需要可追溯的对照审核。见[提案](proposal.md)及[行为契约](specs/translation-release-review/spec.md)。

- 入口与影响面：翻译中心、商品/页面编辑器、装修预览、src/lib/server/revalidate.ts、服务审批记录。
- 直接前置：[D2 #80 draft-protected-ai-translations](../2026-12-31-draft-protected-ai-translations/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[publish-store-service-information](../../publish-store-service-information/proposal.md)（[#9](https://github.com/durunsong/yoyo_mall/issues/9)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 译文审核、发布与恢复。并排显示原文、线上译文、候选稿和字段差异；支持逐条及批量通过、驳回、预览、发布和版本恢复。按源版本与权限复核，更新对应资源缓存和覆盖率，政策仍需业务审批。

**Non-Goals:** 只发布选中的语言和字段，不发布无关装修草稿；恢复生成新版本，不删除历史，不改历史订单。

## Decisions

1. 按字段展示原文、线上版本和候选差异，绑定审核人、审核结果及源版本，政策额外复核审批。
2. 按选中项独立比较版本并发布；以新修订恢复历史内容，定向更新搜索、页面缓存与覆盖率。
3. 整页发布会夹带未审字段或装修，因此事务只切换通过复核的字段指针，失败项保留原因。

## Risks / Trade-offs

- [整页发布会夹带未审字段或装修] → 以「只发布选定商品与横幅英文，再访问搜索和市场预览」验证：通过后对应商品、搜索与目标市场预览一致；另一语种和未选字段不变。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

审核员预览双语商品和横幅，驳回一条，修改另一条原文后批量通过；重新审核有效稿，发布并回滚。

### Acceptance Criteria

1. 未审、驳回和过期稿不出现在公开页面，部分失败明示可重试。
2. 通过后对应商品、搜索与目标市场预览一致；另一语种和未选字段不变。
3. 恢复后缓存与统计同步，操作人和来源可追溯，越权和未审批政策被拒绝。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
