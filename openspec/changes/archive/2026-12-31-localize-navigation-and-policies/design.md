# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#62 统一导航页脚与服务内容翻译](https://github.com/durunsong/yoyo_mall/issues/62) · `main` · A6（一期 · 动态内容双语化） · `YO-MARKETS-V1-A6`

## Context

页脚已有中英专列；服务政策在 store-service 中带审批来源，基础站点文案与帮助内容分散。见[提案](proposal.md)及[行为契约](specs/service-content-localization/spec.md)。

- 入口与影响面：/admin/footer-config、/admin/settings、/api/footer-config、src/components/layout/footer.tsx、src/lib/server/store-service.ts、/help、/faq、/shipping、/returns、/privacy、/terms、/contact。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）、[publish-store-service-information](../../publish-store-service-information/proposal.md)（[#9](https://github.com/durunsong/yoyo_mall/issues/9)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 服务政策与导航同源。统一站点名称/介绍、导航名、页脚、帮助和政策的翻译读写；旧 titleEn/titleZh、nameEn/nameZh 无损回读。政策保留语言、审核来源与版本，修改后待复审，入口和正文同源。

**Non-Goals:** 不猜运费税率、退货天数或联系方式，不允许未审译文或跨市场政策自动兜底；后台界面语言与内容编辑语种独立。

## Decisions

1. 为旧页脚双语列建立兼容读写映射，将服务内容绑定语言、适用范围、审批来源和版本。
2. 让顶栏、页脚、帮助和直达页按同一审批结果解析链接；变更内容或联系信息时重新核准。
3. 普通字段回退可能越过政策审批，因此只展示同一适用范围内仍有效的核准版本，否则说明不可用。

## Risks / Trade-offs

- [普通字段回退可能越过政策审批] → 以「退换说明审批前后、审批失效或联系信息变化」验证：未审批版本不可公开；审批失效仅保留有效旧版或显示不可用，联系信息变更需重核。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

管理员修改页脚帮助名称和新英文退换说明，未审核与审核后分别从页脚、帮助及直接 URL 访问，中文保持旧版。

### Acceptance Criteria

1. 旧数据读写往返无丢失；标题与链接语义一致，不生成死链。
2. 未审批版本不可公开；审批失效仅保留有效旧版或显示不可用，联系信息变更需重核。
3. 两语切换、刷新及移动导航一致，品牌原名和地址不被机器改写。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
