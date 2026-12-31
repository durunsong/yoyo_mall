<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 商城与后台的 Tab 动效

- 同一页面中切换内容面板的页签统一使用 `src/components/ui/tabs.tsx` 导出的 `Tabs`、`TabsList`、`TabsTrigger` 和 `TabsContent`，视觉参考 `docs/tab-motion.html`。商城与管理端的同类视图（例如通知中心的全部／未读）遵循同一规则，给 `TabsList` 设置对应的可访问名称。普通跳转链接、下拉筛选、开关、规格选择和轮播不属于页签。
- 默认 **400ms**，缓动 `cubic-bezier(0.22, 1, 0.36, 1)`。共享选中块按实际位置和尺寸移动，内容从切换方向偏移 10px 淡入，高度平滑变化。不要在业务页额外叠加动画、用变化的 `key` 重建整组页签或复制 Demo 的控制条。
- 保留受控值、深链接、键盘导航和焦点。异步切换只替换面板内容，保留列表，加载期间给面板设置 `aria-busy`。首次渲染及系统要求减少动态效果时直接定位。
- 修改时验证快速反向切换、不同宽度、手机横滚、多行和窗口缩放；运行 `pnpm exec jest --runInBand src/components/ui/tabs.test.tsx` 及受影响页面的测试。

## 商城与后台的输入框宽度

- 列表搜索优先用 `src/components/ui/input.tsx` 的 `ListSearch`，默认最大 28rem，搜索图标、清空按钮、联想列表在同一容器内定位。筛选栏按可用空间换行，宽屏时搜索、筛选和操作同排对齐。加载骨架与实际布局保持一致。
- 按内容而非屏幕宽度决定单行字段的上限。数量、端口等短值通常 8–12rem，姓名、邮箱、密码等常规字段约 28rem，链接等长值可放宽至 42rem。多列可约束整组宽度。不要给基础 `Input` 全局限宽，也不要截短长文编辑区或表格。
- 修改后检查 320px 手机、带侧栏的中等宽度和 1920px 宽屏，确认无溢出，输入、清空、筛选、导出仍可操作。列表回归复用 `tests/e2e/list-filters.cjs`。
