# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#144 C2 让翻译任务脱离浏览器可靠执行](https://github.com/durunsong/yoyo_mall/issues/144) · `YO-L10N-V1-C2` · `main`

## Why

后台 DraftActions 截取前 30 项后由浏览器逐项 run；关页后没有可靠的服务端执行与恢复。已有 TranslationTask 可复用。

## What Changes

采用持久任务和有界分批执行器，页面只提交与查状态。按资源/字段/源版本/目标语/策略去重，使用原子领取、租约、幂等结果、限次退避、优先级与暂停恢复；适配短时请求的部署方式。按服务限额分组并发，记录批次和用量；提供预算闸口给 C4。

**边界与兼容：** 不依赖单个长 HTTP 请求、内存队列或打开标签页；执行入口受限，旧任务可识别。外部已受理而回执不明时先核对，不能直接重试并产生重复费用，无法核对时保留人工处理。

## Capabilities

### New Capabilities

- `translation-job-execution`: 在浏览器关闭后持久执行全部合格任务，支持并发去重、暂停与故障恢复，不重复提交已完成或受理状态不明的调用。

### Modified Capabilities

无。

## Impact

`src/app/admin/translations/draft-actions.tsx`、`/api/admin/translations/tasks`、`src/lib/server/translation-drafts.ts`、Prisma `TranslationTask`、服务端定时或队列执行入口。

直接前置：[#143 C1](https://github.com/durunsong/yoyo_mall/issues/143) `connect-translation-providers`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#78](https://github.com/durunsong/yoyo_mall/issues/78)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)。
