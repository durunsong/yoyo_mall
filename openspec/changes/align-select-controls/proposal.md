# Proposal

## Why

翻译中心的语言和状态下拉框把箭头挤到了文字下方。同类控件分布于商城和后台，逐页修补会遗漏其他入口。

## What Changes

- 统一可见单选框的箭头、间距、边框和交互反馈，避免双重阴影。
- 翻译中心按可用宽度排列筛选项，保证检索、状态和重新扫描都可用。

## Capabilities

### New Capabilities

- `select-presentation`: 单选控件在不同宽度下的呈现和可操作性。

### Modified Capabilities

无。

## Impact

涉及全局表单样式、翻译中心和浏览器回归检查；不改变表单值、接口、选择逻辑或依赖。
