# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#10 修复账户切换时的设置页渲染](https://github.com/durunsong/yoyo_mall/issues/10) · `main` / A · `YO-SHOP-29a464d-08`

**入口、数据与操作**：从 /account/settings 打开慢加载会话，依次切换 loading → authenticated → unauthenticated，模拟资料读取失败后重试。

**代码边界**：src/app/account/settings/page.tsx 与 page.test.tsx、eslint.config.mjs、package.json。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让设置页面在会话加载、登录、退出和换人时保持稳定渲染，同时让条件调用 Hook 的问题能被只读检查拦截。

**Non-Goals:** 更换认证接口、升级依赖、全仓拆分或格式化。

## Decisions

1. **会话切换**：将依赖会话的派生值移到无条件调用路径或纯展示组件，保留原登录行为，避免在提前返回后调用 useMemo。

2. **资料隔离**：随会话变更清理展示数据并忽略旧请求结果，分开处理失败和未登录，避免使用缓存表单冒充新资料。

3. **只读门禁**：在 eslint.config.mjs 恢复 rules-of-hooks 错误级别，package.json 增加不带修复的检查入口，保留现有显式修复能力。

## Risks / Trade-offs

提升规则等级可能暴露其他警告 → 先记录只读基线，区分关联错误与无关警告，不用自动修复或全局禁用掩盖问题。

## Verification

扩展现有 account/settings/page.test.tsx，复跑设置页并检查中英文键盘操作；对只读 lint 前后的 git diff 做一致性比较。

验收依据（[#10](https://github.com/durunsong/yoyo_mall/issues/10)）：

- **AC1** 同一挂载周期切换不出现 Hook 数量错误；骨架、表单和未登录去向正确。
- **AC2** 现有设置测试继续通过，补会话切换回归；资料失败可恢复且不展示上个用户数据。
- **AC3** 只读 lint 能阻止条件 Hook，执行前后 git diff 不变；无关告警单独记录。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
