# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#153 E3 本地化导航、帮助页面与受审政策](https://github.com/durunsong/yoyo_mall/issues/153) · `YO-L10N-V1-E3` · `main`

## Context

导航分区和链接仍有 titleEn/titleZh、nameEn/nameZh；服务内容已有独立审批，通用候选不能直接替代审批。

改动入口与消费方：`/admin/footer-config`、`/api/admin/footer-sections`、`footer-links`、`store-pages`、`service-releases`、`translation-inventory.ts`、`translation-publish.ts`、服务及页脚消费方。

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 允许按语言发布导航和服务页面，但政策只有在对应版本获业务审批后才能被展示或用作回退。契约：[service-content-localization](specs/service-content-localization/spec.md)、[localized-store-pages](specs/localized-store-pages/spec.md)。

**非目标与兼容：** 不翻译真实联络数据、URL、联系方式、富文本结构，不自动承诺新政策。沿用审核权限及已核准回退；缺必需核准版本阻断对应放行。

## Decisions

普通页面复用通用审核；政策候选额外绑定适用范围、源修订、译文修订和业务审批。译文变化后重新审批，不把翻译中心通过视为政策批准。

登记导航、页脚分组、帮助与自定义页面标题、正文和替代文案，按语种编辑与预览。政策仅对获准公开文案辅助生成草稿，关联业务审批及适用版本，强制人工复核；链接指向同一资源。

## Risks / Trade-offs

批量发布或恢复绕过审批 → 所有写入口和公开回退查询都核对业务批准状态；只传允许文本节点，排除联络数据和 URL。

## Migration Plan

沿用旧 slug 与核准版本，无法证明批准的旧内容不升级为新批准；撤回后只恢复适用的核准版本，缺失时交给 F2 阻断。

## Verification

- **真实入口：** `/admin/footer-config` → 页面草稿/服务内容 → `/admin/translations` → 前台页脚、`/{locale}/pages/{slug}`、`/shipping`、`/returns`。
- **前置数据：** 旧中英链接、帮助富文本、已核准旧政策和新日语政策草稿，分开配置编辑与有权审核会话。
- **操作：** 生成并修订后先发布普通页面；尝试批量放行政策，再走业务审批发布，撤回并检查回退。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only support indexing`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 菜单、帮助和页面按语言展示且链接有效；保留旧 slug 和图片，编辑未启用链接不使其上线。
- **AC2** 无权、未审、过期及破坏结构的政策不能上线，缺必需审批可在上线检查定位；恢复只取已核准版。
- **AC3** 旧数据可读且补译计数可核，原始联系信息和用户资料不进入请求，证据中仅使用合成样本。
