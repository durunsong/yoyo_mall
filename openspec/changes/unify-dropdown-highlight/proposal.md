## Why

已选项和悬停项同时带底色时，用户难以判断当前会操作哪一行。项目需要沿用原有外观，只改变高亮条件。

## What Changes

- 让语言菜单、商城和后台的单选下拉框、搜索建议每次只高亮一个目标。
- 保留勾号、文字样式、控件尺寸、鼠标与键盘操作，不替换浏览器原生控件。

## Capabilities

### New Capabilities

- `dropdown-highlight`：区分已选值和当前操作目标。

### Modified Capabilities

无。

## Impact

仅涉及前端组件、全局单选框样式和浏览器回归检查，不改接口、依赖或数据。
