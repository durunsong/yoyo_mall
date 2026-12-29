# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#9 提供可信的配送退换和联系入口](https://github.com/durunsong/yoyo_mall/issues/9) · `main` / A · `YO-SHOP-29a464d-07`

前置：无，可独立开始。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/store-service-information/spec.md)

## 1. 政策可达

- [x] 1.1 补自动化回归：运营提供两套已审内容，顾客打开配送、退换、联系、隐私和条款页，断言可查范围、费用、时效、退换条件与步骤、有效联系方式和必要条款。先运行并记录未满足的断言或已有保护。
- [x] 1.2 复用 StoreInfoPage、原 URL 及页脚配置，按语言与主题选择已审内容，与联系配置分离，避免复制示例文案。重跑本组用例，核实「政策可达」断言通过。

## 2. 资料不足

- [x] 2.1 补自动化回归：仅保留一种语言的退换政策，关闭非必要链接并清空联系方式，断言明确提示缺少对应语言，隐藏可选空导航，缺必要资料阻断发布验收，无示例地址电话。先运行并记录未满足的断言或已有保护。
- [x] 2.2 将已审、缺失与停用分开，按必要性生成检查清单并记录来源；删除固定年份和示例回退，不能把另一语言标成本地内容。重跑本组用例，核实「资料不足」断言通过。

## 3. 读取失败

- [x] 3.1 补自动化回归：联系配置超时后恢复服务并重试，断言同一页面可重试并重新显示有效联系方式，不出现待发布模板。先运行并记录未满足的断言或已有保护。
- [x] 3.2 让配置读取失败保留独立错误分支，重试重新加载，不把错误吞成空配置。重跑本组用例，核实「读取失败」断言通过。

## 4. 集成验证

- [ ] 4.1 扩展 support、navigation/support 与 footer-config 回归，检查中英文桌面、手机和键盘导航，逐项核对运营审批记录与前台实际文案。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [ ] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 实测记录及发布阻断

- 基于 #6 `329a011`（main `29a464d`）联调，按仓库 AGENTS.md、Next 16.3.3 同版指南和本 Change 执行。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、PostgreSQL 18.1 隔离库、Chrome。先验证旧实现缺页脚与帮助链接、错误被吞成空、联系页和页脚各自加载导致状态不同；补测社交平台根地址被误用，兼容不支持 URL.canParse 的运行时。
- `pnpm type-check`、`pnpm build`、`pnpm exec eslint src --no-fix`（0 错误、279 警告）、`pnpm exec jest --runInBand --silent`（101 + 分库 currency 6 / cart 3 / reservations 6）、Prisma diff、`node scripts/check-storefront-i18n.cjs`（494 调用）通过。
- `YOYO_SUPPORT_TEST=1 node tests/e2e/store-service.cjs` 对应本地 35009 和隔离 yoyo_support_test。真实管理员登录、添加未审联系信息；后台列出 9 项阻断，顾客页无示例或未审内容。仅测试库锁表触发请求超时；同页面键盘重试后页脚与联系页共同恢复。成功响应使用浏览器隔离样例，双语 1280/390 键盘进入五个目的页、缺中文退换不展示英文均通过。审批过滤和停用另由 Jest 验证。
- **未通过正式验收**：仓库未提供中英文配送、退换、隐私、服务条款的审批记录及已核实联系渠道。测试数据不是正式资料；4.1、4.2 保留未勾选，资料齐备后按设计复核实际内容再交 #27。未执行发布、对外联系或生产数据操作。
- 2026-12-29 复验：集成版本 `e891af0` 的服务页 E2E 在登录后只等待 `/api/cart`，尚未完成的首页刷新打断了 `/admin/footer-config` 导航。参照批次 `admin-session.cjs`，提交登录前监听主框架导航，等购物车成功、主框架导航和 DOM 就绪后再打开后台。不重试或跳过业务断言。独立生产构建、隔离库实跑 `node tests/e2e/store-service.cjs` 通过：9 个发布阻断、未审联系隐藏、超时重试、双语桌面和移动端键盘导航、缺翻译不回退。未改变正式验收状态。
