# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#60 配置双语热搜与搜索提示](https://github.com/durunsong/yoyo_mall/issues/60) · `main` · A4（一期 · 动态内容双语化） · `YO-MARKETS-V1-A4`

## Context

顶栏与商品页有搜索输入和筛选，未见顾客热搜运营入口；/api/admin/search 是后台检索，不能作为顾客搜索。见[提案](proposal.md)及[行为契约](specs/localized-search-prompts/spec.md)。

- 入口与影响面：/admin 下新增搜索管理；src/components/layout/shadcn-header.tsx、src/components/products/product-search.tsx、/products。
- 直接前置：[A3 #59 unify-bilingual-product-search](../2026-12-31-unify-bilingual-product-search/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 双语热搜与目标跳转。保存搜索项、展示顺序、启停、各语种提示/名称/别名及目标类型。目标用商品 ID、分类 ID 或明确的关键词规则；切语言只变展示，别名接入商品检索。桌面和移动共用配置。

**Non-Goals:** 保留旧自由文本与查询链接；无配置继续用词典提示，不向顾客暴露后台检索数据。

## Decisions

1. 区分商品、分类、关键词三种目标，保存稳定目标键、排序、启停和每语提示及别名。
2. 让顶栏与商品页读同一公开配置；目标重新验可见性，别名转交 A3，支持键盘移动和退出。
3. 直接把展示词当查询会改变目标，因此保留明确的目标类型和 ID，失效项隐藏或说明，不跳全量。

## Risks / Trade-offs

- [直接把展示词当查询会改变目标] → 以「禁用一项、撤下目标并删除另一项译文」验证：禁用、下架和不存在目标不引向无关全量列表；缺译有后台提示。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

配置「蓝牙耳机 / Bluetooth Headphones」指向同一分类，另配直达商品和关键词项；打开两种语言的搜索框，逐条点击并刷新。

### Acceptance Criteria

1. 提示、词条、排序按语言更新，三种目标各自打开正确结果，别名能命中。
2. 禁用、下架和不存在目标不引向无关全量列表；缺译有后台提示。
3. 清除配置恢复原搜索，手机与键盘可选择、退出；非管理员不能改动。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
