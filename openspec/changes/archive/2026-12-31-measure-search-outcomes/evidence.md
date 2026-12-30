## E2 · 统计热词与无结果搜索

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`），实际验收基于 [E1 #120](https://github.com/durunsong/yoyo_mall/pull/120) `437dade052e0e54706a57a750c12a581cb2d6d11`，先合该项及依赖。跨项验收归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- 复用匿名访问与 `/api/shopping-events`，新增单独搜索同意标记，旧访问默认不授权。仅顶栏或列表明确提交且成功返回后异步发送，服务端复核市场、语言、首屏商品和总数，事件键去重，点击只允许本次结果。逐键联想、拒绝、检索失败和疑似个人信息不计入，撤回删除关联事件。`/admin/analytics` 按 UTC 时间段、市场、语言展示热词、点击和无结果比例，支持带入同义词维护后重查，不改历史。
- 红灯：重复事件 4 而非 3，邮箱未过滤，空样本比例未定义，旧授权可写搜索。`tests/e2e/search-outcomes.cjs` 实测 IE/AU、英文键盘和中文 390px，3 次搜索 1 次空、1 次点击，刷新重放、伪造、匿名拒绝、翻译查询受阻、补词、接收端故障及撤回后继续购物；分库集成另验全局停用。隐私规则保守但不保证识别任意个人信息；仅统计首屏及其点击，复核期间目录不同宁可漏计，未做高流量压测。
- `20261230002700_search_submissions` 增量迁移；隔离旧库 357875fa26a7 事务回滚再重放，两读旧访问 false、0 条提交，旧库存和预留不变，不补造历史。异常时关闭采集、退回原读版本，保留新增数据。
- 用户免用 engineering-standards，无外部案例或 SHA。依据项目约定及安装版 Next 16.3.3 Route Handlers、Server and Client Components、useSearchParams。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、PostgreSQL 18.1、Playwright 1.62.1 / Chrome。本地隔离数据，未操作生产、实付或外发邮件。
- `pnpm exec prettier --check`（相关文件）、`pnpm type-check`、`pnpm lint:check`（193 警告 0 错）、`node scripts/check-storefront-i18n.cjs`（533 处）、`python3 tests/e2e/batch.py --only jest analytics catalog variant` 均退出 0；1d334aade95a 迁移与结构对照、生产构建、325 项 Jest、3 组 Chrome 通过并清理。
