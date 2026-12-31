# Proposal

## Why

后台长页面滚动后顶部搜索和通知不可达，管理员也缺少统一的内容刷新和扩展操作。

## What Changes

- 固定后台顶栏，面包屑右侧增加刷新和全屏切换按钮。
- 刷新仅重读当前页面，按真实读取生命周期显示进度。

## Capabilities

### Modified Capabilities

- `admin-navigation`：统一管理端页面操作与内容全屏。

## Impact

仅变更后台布局、客户端读取和相关测试。不改商城、权限、接口契约或数据库。
