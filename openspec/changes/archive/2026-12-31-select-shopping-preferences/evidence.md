## B4 · 切换地区语言与交易币种

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合 [A4 #98](https://github.com/durunsong/yoyo_mall/pull/98) `c3f45eb7869a21b6d33b2602c19a1ea277a31671`、[B1 #102](https://github.com/durunsong/yoyo_mall/pull/102) `f81ca3937e10fbb16aaa2a8790edaedbb4ad9c44`、[A7 #101](https://github.com/durunsong/yoyo_mall/pull/101) `2748b0bb0536cc36afd306a5aef3b7186218d319` 及各自前置；集成基线 `00264bf321dc147c48b255507f2ceddfd2b5de6c`。本分支不含 B2/B3，B5 合流。

- 桌面、手机菜单和账户设置使用同一确认面板，原语言快捷入口保留。显式路径优先于手选语言、浏览器推荐与店铺默认；地区只从可服务市场推荐。按访客、账号分开保存浏览器 Cookie，非跨设备同步；SSR 复核已发布币种及版本，过期需重选。跨标签通知刷新，账号或偏好变更卸载旧面板并取消在途读取；登录购物车服务端再次保护。未引入数据库迁移，回退时撤入口、停止读取新偏好，不修改地址和历史交易。
- 本项只确认偏好；商品展示与筛选交 B5，非空购物车变更交易条件先阻止，交 B6 复核；跨币交易待 B7 验收。最终端到端归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。未操作生产或真实收付、发信。

## 验收与复跑

- 红灯：原浏览器在选 Sky 加购后找不到偏好入口。另发现无 Cookie 时中文首访订单被冻结为 en-US，修复后 SSR、购物车和建单共用语言决策，USD 不变。登录退出测试改为与 Auth 回调一致的 localhost，等完整跳转和按钮启用再按 Enter。
- `tests/e2e/shopping-preferences.cjs`：从 `/products?category=office&search=Slate` 选 Sky 访客加购，中文刷新保留 SKU、US/USD 与购物车；非空拦截，清车后仅切 EUR 保留筛选；取消、未允许 JPY 400、已停用 DE 409 均不覆盖。390px 手机键盘恢复 US；登录用户仅切币，另一标签同步，已存地址逐字段相同；非空账户车 409，登出还原访客，换人后旧请求 409。旧无偏好链接、语言发布、旧库、规格、订单退款与地址回归通过。
- Node 22.23.2、pnpm 9.15.9、Next 16.3.3、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。`python3 tests/e2e/batch.py --only jest settings locale guest` 退出 0，迁移与结构检查、生产构建、264 项 Jest（194 + 70 分库）、3 组浏览器通过；先前扩展运行中 `variant catalog legacy address` 四组也通过，原 locale 退出跳转时序失败修正后单独及整组复跑通过。`pnpm type-check`、`pnpm lint:check`（0 错误、205 警告）、`node scripts/check-storefront-i18n.cjs`（527 处）、`openspec validate --all --strict`（36/36）通过。
- 用户明确免用 engineering-standards，无外部案例或 SHA。按项目规范、安装版 Next 国际化、Cookies、Route Handler、useSearchParams 和 useRouter 指南及以上验收执行。
