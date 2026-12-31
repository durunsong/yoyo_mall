# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#157 F2 引导运营预览、检查并开通新市场](https://github.com/durunsong/yoyo_mall/issues/157) · `YO-L10N-V1-F2` · `main`

## Context

语言、市场、翻译和价格配送分别可管理，但缺少统一的配置入口和可逐项修复的上线判断。

改动入口与消费方：现有后台导航、`/admin/settings` 的语言和销售市场、`/admin/translations`、`/admin/products` 市场定价、配送和费用、装修预览、`/api/admin/sales-markets`。

直接前置：[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`、[#151 E1](https://github.com/durunsong/yoyo_mall/issues/151) `localize-search-discovery`、[#152 E2](https://github.com/durunsong/yoyo_mall/issues/152) `translate-versioned-merchandising`、[#153 E3](https://github.com/durunsong/yoyo_mall/issues/153) `translate-reviewed-store-pages`、[#154 E4](https://github.com/durunsong/yoyo_mall/issues/154) `translate-promotions-and-mail`、[#155 E5](https://github.com/durunsong/yoyo_mall/issues/155) `localize-shopping-and-notifications`、[#156 F1](https://github.com/durunsong/yoyo_mall/issues/156) `configure-regional-shopping-rules`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 提供从停用市场草稿到预览、检查和启停的引导，最终确认时核对当前交易能力与内容审批，拒绝失效预览。契约：[market-activation-readiness](specs/market-activation-readiness/spec.md)。

**非目标与兼容：** 复制不继承上线状态、审批、渠道授权或未经核实的运费税费。语言发布不自动开市场，开市场不连带发布别的模块；预览不得进入公开缓存。

## Decisions

向导链接到原管理页面，不在客户端复制业务校验。按国家、语言和修订生成预览及检查清单，确认时服务端重读同一范围，比较检查依据并在生效前拒绝变化。

以现有页面组成全球化入口与向导：创建停用市场或复制安全设置→选择/筹备语言→补译→选择已验证币种及规则→按国家/语言预览→服务端重新检查→确认发布/停用。列明阻断、可回退告警、原因和修复链接。

## Risks / Trade-offs

复制时带出授权或预览泄漏 → 只复制允许的非敏感草稿设置。阻断与可回退告警分列，缺项商品必须明确排除且不进入可售集合，未选模块不得被发布。

## Migration Plan

保留原管理入口，直达启用操作同样复核，已有市场不批量改状态。异常停用新市场、撤销公开缓存并保留草稿和订单记录。

## Verification

- **真实入口：** `/admin/settings` → 销售市场（新增开通引导）→ 翻译、价格、配送和合规入口 → 前台市场选择器。
- **前置数据：** 已开放中英市场和一批有价格/缺价格商品，日语筹备、未批政策、失效线路；另有可复用 EUR 市场。
- **操作：** 创建日本市场，逐项修复缺包、关键译文、价格、币种、物流、税费及政策；预览后并发撤销线路再发布，修复后发布并停用。复制配置创建法国草稿。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only settings market_admin market_price market_locale`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 向导显示缺失对象、严重度与修复入口；覆盖率不把回退当完成。未就绪商品可明确排除，不允许作为可售放行；核心缺项不得仅靠前端绕过。
- **AC2** 预览与最终发布一致，失效预览和越权被拦；草稿及复制对象不公开，成功后可选且只有已批内容，停用不改订单。
- **AC3** 重复发布不重复建市场或生成翻译；复用同语言不重复翻译。既有后台直达入口和旧市场继续可用。
