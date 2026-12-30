# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#79 集中盘点缺译与过期译文](https://github.com/durunsong/yoyo_mall/issues/79) · `main` · D1（四期 · AI 翻译与审核） · `YO-MARKETS-V1-D1`

## Context

静态检查仅核对词典调用；动态内容没有统一分母、原文版本与失效提醒。见[提案](proposal.md)及[行为契约](specs/translation-coverage/spec.md)。

- 入口与影响面：新增 /admin 翻译中心；语言目录、商品/分类/搜索/装修/政策与通知编辑器、scripts/check-storefront-i18n.cjs。
- 直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[publish-configured-storefront-home](../../publish-configured-storefront-home/proposal.md)（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）、[publish-store-service-information](../../publish-store-service-information/proposal.md)（[#9](https://github.com/durunsong/yoyo_mall/issues/9)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 动态翻译覆盖率与定位。按资源、字段、语言和源版本盘点，明确可译必填字段分母、已发布覆盖率、缺译、草稿、待审核、过期和排除项；支持筛选、定位原编辑页和人工补译。新资源使用同一登记契约。

**Non-Goals:** 静态词典与动态覆盖率分别统计；不将回退值算完成，不拿客户输入和历史账单做翻译源。

## Decisions

1. 登记资源种类、稳定 ID、字段、必填性、语种和源版本，按同一集合生成列表及覆盖率。
2. 在翻译中心按缺译、草稿、待审、过期等筛选并深链编辑器，手工补译后重算；静态词典单列。
3. 回退值会虚增完成率，因此只有当前源版本下的有效已发布译文进入分子，来源不明待确认。

## Risks / Trade-offs

- [回退值会虚增完成率] → 以「重复扫描、停用资源并导入来源不明旧内容」验证：同源重扫不重复；删除或停用资源按规定移出分母，旧内容来源不明标待确认。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

准备 4 个必译字段，其中 2 个已发布、1 空、1 草稿；查看英文进度，再修改已译字段原文并手工补译。

### Acceptance Criteria

1. 初始 2/4，原文变化后仅受影响译文过期；列表与统计一致，审核发布后恢复。
2. 同源重扫不重复；删除或停用资源按规定移出分母，旧内容来源不明标待确认。
3. 可直接定位商品、搜索和模块字段，用户内容、原始地址与凭据不出现在任务里。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
