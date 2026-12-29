# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#10 修复账户切换时的设置页渲染](https://github.com/durunsong/yoyo_mall/issues/10) · `main` / A · `YO-SHOP-29a464d-08`

## Why

设置页在未认证时提前返回，此后才调用 useMemo；Hooks 顺序被降级为警告，现有 lint 会自动修复。

## What Changes

- 保持 Hooks 调用顺序固定或提取纯展示组件，恢复 Hooks 顺序检查为错误，提供只检查不改文件的命令。保留现有账户接口和登录行为，不做全仓拆分、依赖升级或格式化。
- 让设置页面在会话加载、登录、退出和换人时保持稳定渲染，同时让条件调用 Hook 的问题能被只读检查拦截。
- 不包含：更换认证接口、升级依赖、全仓拆分或格式化。

## Capabilities

### New Capabilities

- `account-settings-session`: 修复账户切换时的设置页渲染，详见[行为与场景](specs/account-settings-session/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/account/settings/page.tsx 与 page.test.tsx、eslint.config.mjs、package.json。
- 直接前置：无，可独立开始。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
