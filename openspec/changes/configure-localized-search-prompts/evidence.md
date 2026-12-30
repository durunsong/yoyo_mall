## A4 · 配置双语热搜与搜索提示

[A1 #95](https://github.com/durunsong/yoyo_mall/pull/95) → [A2 #96](https://github.com/durunsong/yoyo_mall/pull/96) → [A3 #97](https://github.com/durunsong/yoyo_mall/pull/97) → 本项。`main` 基线 bbf35959b6eddd831f654e921e5652aa15930ae2，联调含 A3 `24e9a1fdd0f80718f70126b869977bbeb59c34de`，前置合入前差异包含上游代码。

- 入口 `/admin/settings` → 网站设置 → 搜索提示与热搜。独立保存中英提示、名称、别名、显示顺序与启用状态，选择商品、分类或填写固定查询词。单次原子版本检查，冲突 409，失效目标、重复别名和空目标拒绝；缺译在后台提示，该语言不展示缺少名称的项。
- 顶栏和商品列表共用服务端按语言筛选后的标题、目标链接。自由搜索保留，别名整词匹配 A3，在原有可见性和过滤范围内合并结果，关键词不递归。无运营配置按词典显示。新加载时检查目标状态，不为已打开的旧页面实时推送。后台选择器面向当前目录，未验证大规模目录性能。
- 增量 `20261230000400_search_prompts` 保存独立配置。旧库缺表读默认，不向缺表环境写入。回滚恢复旧应用并保留表。临时库以 SKU BILLY、价格 55 对照，重放新表、插入双语提示、隐藏并恢复表后旧数据和新配置均一致。未操作生产。

## 验收与复跑

- 首次浏览器在真实管理员设置页复现缺少搜索配置入口。`tests/e2e/search-prompts.cjs` 登录录入蓝牙耳机 / Bluetooth Headphones、直达 Studio Pods、查询 STUDIO-BT。英文桌面键盘与 390px 中文触屏检查顺序、方向键/退出、三类跳转及刷新；列表点击语言菜单中英往返，标题和提示切换，分类 ID 和 URL 保持不变。三种别名命中同一 ID，顾客页面未请求管理检索。撤下、禁用、缺译、非法 ID、过期版本、清空恢复自由搜索、匿名 401 和会员 403 均通过。切语测试等待菜单实际卸载，避免关闭动画回收焦点。
- 另复现脚本未加载时回车丢失关键词，改用原生 GET 与表单实际输入值。禁用 JS 从首页提交验证 `/products?search=STUDIO-BT`，启用 JS 重开此 URL 返回同一商品；流式结果页本身仍依赖 JS，不宣称无脚本站点可用。集成验收复用交 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、临时 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`python3 tests/e2e/batch.py --only jest locale catalog settings legacy home` 退出 0，迁移对照、生产构建、251 项分库 Jest、5 组浏览器通过。`pnpm type-check`、`pnpm lint:check`（0 错误、203 警告）、`node scripts/check-storefront-i18n.cjs`（527 处两语）、`openspec validate --all --strict`（33/33）通过。
- 按用户最新指示不使用 engineering-standards，无外部案例和版本。依据仓库规范及安装版 Next 国际化、路由与查询参数指南执行。
