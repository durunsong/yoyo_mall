## B8 · 自动更新汇率并支持人工接管

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合 [B2 #103](https://github.com/durunsong/yoyo_mall/pull/103) `b50f97d60dfdc4525dab68ec6d4baae3a34dc5af` 及其前置；验收基于该提交，不依赖 B7。跨期联调归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 先部署增量表。每币对默认关闭，`runDueRates` 接收服务端适配器，按频率执行，支持补跑。网络请求有超时且在事务外；写入前串行化复核开关、锁、配置和策略版本，校验方向、精度、样本时点及寿命，原子发布新版本与观测水位。手工发布或恢复优先且锁定；再次启用不代替解锁。回退先停自动任务，保留历史、水位和手工功能。隔离旧库应用迁移、重复配置两次并隐藏再恢复新表，原 `CNY/USD` v1 7.200000000000 与截止时间不变，配置仅一条且关闭。
- 先观察 GET 缺配置、更新模块未实现、页面缺频率字段。分库集成复测未授权源 403、并发一次落地、间隔内不读、未来/晚到/零值/异常拒绝、在途手工接管、锁定及停用零调用、恢复清除失败记录。`tests/e2e/rates.cjs` 登录管理员在 390px `/admin/settings` 启用隔离源，USD 100 试算 CNY 731；重放、晚到、无效和超时不续期，过期拒绝报价；补跑 732、人工锁定 750、解锁后 733、关闭，原单仍为 USD 100。
- **未接生产供应商、密钥或定时调度**。交互模拟仅限显式开启的本机隔离库；正式源未获授权时关闭。未操作生产、实付或外发邮件。
- 用户免用 engineering-standards，无外部案例与 SHA。依据仓库规范及安装版 Next 16.3.3 Route Handlers、Server and Client Components。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome。
- `pnpm type-check`、`node scripts/check-storefront-i18n.cjs`（双语 527 处）、`pnpm lint:check`（0 错误 206 警告）、`python3 tests/e2e/batch.py --only jest legacy catalog` 退出 0：迁移、结构对照、生产构建、196 个 Jest 和 67 个分库集成、两组浏览器通过，批次 4058e793ab05 已清理。`openspec validate --all --strict` 33/33，任务 10/10；UTF-8、链接及空白检查通过。
