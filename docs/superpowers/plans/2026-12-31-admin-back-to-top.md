# 管理端回顶实施计划

按[选定的进度圆环设计](../specs/2026-12-31-admin-back-to-top-design.md)，在 React 管理端公共布局中复用 Button、Lucide 和 Tailwind，不引入新依赖。

- [x] 在 `src/components/admin/admin-layout.test.tsx` 通过实际布局验证 300px 边界、页面与独立滚动区、点击回顶和焦点，先确认缺少按钮时失败。
- [x] 在同目录 `admin-layout.tsx` 接入 `admin-back-to-top.tsx`，保持页面底部操作可达，避免滚动导致整个后台重渲染。
- [x] 增加恢复位置、内容与视口高度变化、进度边界、减少动画与卸载清理检查，完成进度圆环和中英文提示。
- [x] 运行 Jest、类型与格式检查，用浏览器验证窄屏、桌面、深色和键盘交互。复查本次差异，隔离其他在途改动再推送。
