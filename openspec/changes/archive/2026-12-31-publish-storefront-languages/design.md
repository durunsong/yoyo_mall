# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#57 管理可发布语言与缺译回退](https://github.com/durunsong/yoyo_mall/issues/57) · `main` · A1（一期 · 动态内容双语化） · `YO-MARKETS-V1-A1`

## Context

语言类型固定中英，店铺默认、路径和偏好已有解析顺序；静态词典检查不统计运营内容。见[提案](proposal.md)及[行为契约](specs/language-publication/spec.md)。

- 入口与影响面：/admin/settings → 国际化管理（新增）；src/lib/i18n/locale.ts、src/lib/server/storefront-locale.ts、src/proxy.ts、public/locales、SystemSettings。
- 直接前置：无，可从 main 基线独立开始。
- 已合入的复用基线：[unify-storefront-localization](../../unify-storefront-localization/proposal.md)（[#6](https://github.com/durunsong/yoyo_mall/issues/6)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 语言目录与字段回退。建立语言目录，维护启停、排序、默认、草稿和发布；中英先行。区分店铺默认、资源原文语种和译文状态。统一按已发布目标译文→可用默认译文→原文逐字段回退，记缺译；无可用内容则隐藏可选项或阻止必填项发布。政策仅用已审核版本。

**Non-Goals:** 兼容无目录旧库和旧语言标记，不将现有中文按店铺英文默认值批量标成英文；不发布未备齐界面词典的新语种。

## Decisions

1. 为语言代码建立唯一发布记录，原子切换默认项，校验整套词典而非依赖空字典回退。
2. 让 storefrontLocale、代理和选择器共用有效目录；字段解析同时返回值、来源语言、源版本和缺译状态。
3. 把店铺默认当原文会误标历史中文，因此未知来源保留待确认，按资源、字段、目标语及源版本去重统计。

## Risks / Trade-offs

- [把店铺默认当原文会误标历史中文] → 以「重复建语言、关闭唯一默认或发布无词典草稿」验证：未发布语言不出现在选择器，重复代码、停用唯一默认及缺词典发布均失败，原配置不变。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

管理员建立中英、一个无词典的草稿语言，分别用 /en-US、/zh-CN 和无前缀 / 进入，再禁用非默认语言并刷新旧链接。

### Acceptance Criteria

1. 路径优先于已选偏好再到店铺默认；SSR、刷新、html lang 与客户端一致。
2. 未发布语言不出现在选择器，重复代码、停用唯一默认及缺词典发布均失败，原配置不变。
3. 构造空译文和完整译文，分别断言回退来源、缺译计数及缓存刷新；未知路径仍为 404。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
