# A1 独立验收记录

[总览 #55](https://github.com/durunsong/yoyo_mall/issues/55) · [子项 #57](https://github.com/durunsong/yoyo_mall/issues/57) · 2026-12-30 · 基线 `bbf35959b6eddd831f654e921e5652aa15930ae2`，验收版本为随本记录提交的代码。

## 可复用路径

1. 初始失败：`pnpm exec jest --runInBand src/lib/i18n/storefront.test.ts` 命中已撤回的中文偏好；根页面和设置路由补测 5 项失败（错误跳转，非法更新返回 200）；浏览器找不到「国际化管理」。审核时另补旧客户端仅改默认的失败回归。
2. 从 `tests/e2e/storefront-localization.cjs` 调用 `language-publication.cjs`，隔离库注册顾客和管理员，使用真实登录表单。匿名、顾客写设置分别 401、403；管理员通过 `/admin/settings` 建立中英目录、fr-FR 草稿、切默认、重排、保存。重复、撤回默认、强制发布无词典语言三次 400，重读数据库确认原记录未被覆盖。
3. 新浏览器访问 `/` 使用中文，显式 `/en-US` 后再访问 `/` 为英文。分别校验服务端 HTML、客户端语言、两项选择器；英文站点描述为空时读「书架商店」，后台显示回退至 zh-CN、缺译 1。390px 下补译 Bookcase store，保存刷新后计数 0 且网页描述更新。撤回英文，旧客户端不能重设英文默认，刷新旧链接进入中文，保留查询，草稿路径 404。旧本地偏好与无偏好样本分开；等待根跳转完成再核对最终 HTML。旧设置脚本按当前 `LoadingRegion` 的 status 与对应语言检查慢会话，不再等待已移除的 aria-busy。
4. 逐字段回退、未知原文、去重、隐藏、必填阻断与政策核准在 `src/lib/i18n/publication.test.ts` 验证。缺译按当前资源快照计算，不计浏览次数。站点描述是首个接入字段；商品、装修、政策等编辑与全链路分别由后续子项、[#56](https://github.com/durunsong/yoyo_mall/issues/56) 负责。

## 复验和恢复

- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1（外部工具环境 NODE_PATH）、本机 Chrome。用户取消外部标准库要求；遵守本仓规范及安装版国际化、代理、路由指南。
- `python3 tests/e2e/batch.py --only jest locale settings legacy indexing home` 退出 0：全量重放、差异检查、生产构建、245 项分库 Jest、五组浏览器及清理通过。首轮分库跳过的 63 项由其余 15 组实际运行。`pnpm type-check`、`pnpm lint:check`（0 错误，206 条已有警告）、`node scripts/check-storefront-i18n.cjs`（527 处、两语）均退出 0。
- 基线迁移检查原先因 siteName 默认值仍为 YoYo Mall 失败。独立临时 PostgreSQL 重放至 20261229001100，写入「已有店名」、zh，依序执行两份新迁移，原两列不变且目录为 NULL。设置目录后临时改名隐藏该列，旧查询结果不变；恢复列名后 zh-CN 发布记录仍在。另以 legacy 浏览器验证缺列读取。无历史补录；回退时暂停目录写入、保留列并恢复前一应用版本。未连接生产服务。

## 审查追加验证

- 先运行设置与目录读取单测，4 项按预期失败。修复后 12/12 通过。目录更新携带读取时的 updatedAt，过期返回 409；旧库未迁移时管理员可读，拒绝写入。站点名必填校验与缺译阻断共用非空判定。
- Chrome 复现清空原文与译文后仍多出一项通用描述，修正后不再输出该 meta。真实后台登录验证过期保存不能重新发布英文；临时隐藏设置表时显式英文请求返回 503/no-store，恢复后仍跳转至中文。只在隔离库执行。
- 严格 OpenSpec 校验 30/30；类型检查、词典检查、差异及 UTF-8 检查通过，lint 无错误（206 条已有警告）。
