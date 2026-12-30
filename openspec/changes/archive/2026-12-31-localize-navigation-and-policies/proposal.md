# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#62 统一导航页脚与服务内容翻译](https://github.com/durunsong/yoyo_mall/issues/62) · `main` · A6（一期 · 动态内容双语化） · `YO-MARKETS-V1-A6`

## Why

页脚已有中英专列；服务政策在 store-service 中带审批来源，基础站点文案与帮助内容分散。

## What Changes

- 统一站点名称/介绍、导航名、页脚、帮助和政策的翻译读写；旧 titleEn/titleZh、nameEn/nameZh 无损回读。政策保留语言、审核来源与版本，修改后待复审，入口和正文同源。
- 范围边界：不猜运费税率、退货天数或联系方式，不允许未审译文或跨市场政策自动兜底；后台界面语言与内容编辑语种独立。

## Capabilities

### New Capabilities

- `service-content-localization`：服务政策与导航同源，见[行为与场景](specs/service-content-localization/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/footer-config、/admin/settings、/api/footer-config、src/components/layout/footer.tsx、src/lib/server/store-service.ts、/help、/faq、/shipping、/returns、/privacy、/terms、/contact。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
