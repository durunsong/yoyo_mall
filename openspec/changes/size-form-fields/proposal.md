## Why

后台订单搜索占满整行并将导出挤到下一行，其他列表和宽屏表单也存在单行字段过宽、手机端被挤窄的问题。

## What Changes

- 统一商城和管理端列表搜索的最大宽度、换行、图标与清空按钮定位。
- 约束常规编辑区域和短字段，保留长文、表格和弹窗原有用途。

## Capabilities

### New Capabilities

- `field-layout`: 输入框与筛选工具栏响应式排版。

### Modified Capabilities

无。

## Impact

仅修改前端布局、规则、测试。不修改查询、导出、数据校验和交易行为。
