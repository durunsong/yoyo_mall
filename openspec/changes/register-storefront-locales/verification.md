## A1 交付与验收

- 以 `main` 的 `13469ab9de0f7e9d18ca3ae6c84a6d9b3f231100` 为基线，代码验收版本 `591fb4d4871cd1f4bdc80e03bca9a78a0d79a492`；后续仅补交核验记录与任务状态。无前置 PR。
- 目录区分管理、自动生成目标和公开语言。新增显示名、来源、回退和自动翻译设置；规范旧别名，拒绝重复、未知、回退环、默认语失效及缺包。设置保存延用版本保护。翻译中心、原页、任务和审核用同一目录；无动态存储能力的双语发布适配器不能把其他语种写入中文槽位。
- 依用户明确豁免，未引用 `engineering-standards`（案例路径、版本 SHA 均不适用）。按仓库 `AGENTS.md`、Next.js 16.3.3 本地 Route Handlers / Server and Client Components 指南、OpenSpec 和现有鉴权/审计路径核验。未增加依赖或修改数据库结构。

### 可复现证据

环境：Node 22.23.2、pnpm 9.15.9、OpenSpec 2.5.0、Docker 29.9.2、PostgreSQL 18.1、Playwright 1.61.1 + Chrome。E2E 使用独立临时数据库、迁移和 `pnpm build` 生产模式本地服务，不接入生产账号、真实供应商或真实邮件。

- RED：`pnpm exec jest --runInBand src/lib/i18n/publication.test.ts` 原实现不接受日语新属性；补充反例后暴露未知引用可写、历史非法草稿使已停用英语重新出现、未知来源仍生成。浏览器先后在 `ja-JP 显示名称` 和翻译中心目标下拉缺少日语处失败。
- GREEN：`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'` 74 套、255 项通过。`src/lib/i18n/publication.test.ts` 含 US/CA 共用英语、排除源语、日法筹备仅选日语、就绪注入、别名与回退反例。
- `python3 tests/e2e/batch.py --only settings locale`：两组通过。`tests/e2e/language-publication.cjs` 在 390px 键盘填写日语、重开比对四项目录；普通用户和匿名拒绝，坏配置写前后相同；已登记日语通过任务查询与审核的语言校验，未登记德语 400。翻译中心选日语跳原页仍为日语。匿名菜单为 2 → 3 → 2，停用后日语偏好回退中文，候选「本棚」不丢，恢复目录等于原快照。旧中英链接、筛选参数与登录隔离通过。
- 模拟边界：日语未就绪时走真实设置 PUT 验证拒绝；就绪由单测注入、浏览器用隔离库预置发布状态，非真实语言包上线。自动目标为纯目录投影，未调用翻译服务。运行时包和路由分别由 A2/A3 接管，业务字段/生成/审核和消费入口由 B–E 接入，市场与全链路由 F1–F3 验收。
- `pnpm type-check`、`pnpm lint:check`（0 错误、193 警告）、`node scripts/check-storefront-i18n.cjs`（551 个调用、两套内置包）、`openspec validate register-storefront-locales --strict`、`openspec validate --all --strict`（本工作树 69/69）、`git diff --cached --check`、UTF-8 无 BOM / 替换字符检查通过。
- 扩展回归：六组并跑时 locale、home 到达 160 秒上限，不计通过。审查发现关闭生成时需保留 503 优先级，已恢复。最终按上方设置与语言两组、`python3 tests/e2e/batch.py --only home`、`python3 tests/e2e/batch.py --only catalog mail promotions` 分开复跑，六组全部退出 0；覆盖草稿、审核、商品、营销邮件与促销。临时容器均已清理。未执行无关全库集成测试。
