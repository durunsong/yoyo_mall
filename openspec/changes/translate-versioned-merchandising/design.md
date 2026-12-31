# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#152 E2 在首页装修与公告中复用翻译编辑](https://github.com/durunsong/yoyo_mall/issues/152) · `YO-L10N-V1-E2` · `main`

## Context

首页模块、横幅和公告已有双语与市场发布版本；新语种候选需要绑定实际装修版本，不能发布时带出其他草稿。

改动入口与消费方：`/admin/home-config`、`/admin/home-config/banners`、`/admin/settings` 公告、`/api/admin/campaign-copy`、`src/lib/i18n/campaign.ts`、装修预览/发布及首页、商详。

直接前置：[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 将装修和公告译文绑定到具体内容版本与投放范围，独立发布某种语言时不带出其他布局或市场素材。契约：[merchandising-translations](specs/merchandising-translations/spec.md)。

**非目标与兼容：** 保留中英配置、链接、素材、排期和投放市场；不自动重绘图片或翻译图片内像素，不因翻译发布未选装修。

## Decisions

以模块稳定 ID、装修修订、投放范围和语言关联字段；市场素材仍由原配置决定。预览显式选择版本和时间，不用数组序号关联候选，也不将预览响应写入公共缓存。

登记模块标题、副标题、描述、按钮、Banner 文案/替代文字、公告及站点名称描述；按模块 ID、版本与语言关联，原页修改、锁定、定时预览和恢复沿用现有流程，区分市场专属素材与通用文案。

## Risks / Trade-offs

定时切换或重排让过期任务写入新版 → 比对投放修订与有效期，发布只合并选中版本的获批字段，变更后按投放范围失效缓存。

## Migration Plan

从旧双语配置建立映射，D4 复扫并对照素材和链接。恢复时选历史有效投放及其文案，未发布布局仍保留为草稿。

## Verification

- **真实入口：** `/admin/home-config` → 编辑模块/市场预览；横幅和设置中的公告 → 商城语言首页及商品页。
- **前置数据：** 两个市场同一横幅不同素材，已发布首页、未发布布局改动和限时公告，日语包可用。
- **操作：** 新增中文文案、修订日语按钮，预览并只发布日语；拖动模块、修改排期、切市场，恢复上版。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only home settings market_admin`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 各入口可从原页查看候选且历史扫描可找到；前台只展示有效时段和市场的已发布文案，按钮目标与素材不变。
- **AC2** 重排不串稿、过期任务不能写入新装修版本；未选布局、其他市场和语言不受影响。
- **AC3** 验证旧双语升级、预览隔离、缓存更新与回滚；缺替代文案及坏链接按既有规则提示或隐藏。
