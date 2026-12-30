# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#57 管理可发布语言与缺译回退](https://github.com/durunsong/yoyo_mall/issues/57) · `main` · A1（一期 · 动态内容双语化） · `YO-MARKETS-V1-A1`

## Why

语言类型固定中英，店铺默认、路径和偏好已有解析顺序；静态词典检查不统计运营内容。

## What Changes

- 建立语言目录，维护启停、排序、默认、草稿和发布；中英先行。区分店铺默认、资源原文语种和译文状态。统一按已发布目标译文→可用默认译文→原文逐字段回退，记缺译；无可用内容则隐藏可选项或阻止必填项发布。政策仅用已审核版本。
- 范围边界：兼容无目录旧库和旧语言标记，不将现有中文按店铺英文默认值批量标成英文；不发布未备齐界面词典的新语种。

## Capabilities

### New Capabilities

- `language-publication`：语言目录与字段回退，见[行为与场景](specs/language-publication/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/settings → 国际化管理（新增）；src/lib/i18n/locale.ts、src/lib/server/storefront-locale.ts、src/proxy.ts、public/locales、SystemSettings。
- 直接前置：无，可从 main 基线独立开始。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
