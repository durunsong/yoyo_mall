## D4 新语种历史补译

验收代码 `28009408a57b1fc6f4363c47c88180d9dba3d9a8`，集成 `main` `3a0a009f082f9b7a9741ea3aa5d286e2a05abbcb`、D2 `ccbf98712720c9ba53bbc4ca3f5d6e7301f99f99`、A3 `7b33bb265e9c72d899f5890f8edfc3eeee10c54f`。用户豁免 engineering-standards，案例路径与版本不适用。按 AGENTS、Next.js 16.3.3 本地文档、仓库事务及候选契约。Node 22.23.2、pnpm 9.15.9、Prisma 5.22、隔离 Docker PostgreSQL 18.1、Playwright 1.61.1 / Chrome、OpenSpec 2.5.0。

- `pnpm exec jest --runInBand src/lib/i18n/backfill.test.ts` 先缺少分类器模块，后 2/2。先部署 `20261231004700_translation_backfills`；按操作者、语言、资源和修订分批扫描，预估不建翻译任务，排队前重读，每页游标同事务推进。暂停不取消已生成任务；重新预估更新状态。导入逐行核对版本、范围与保护规则，只存人工候选。回退可暂停扫描并保留游标表与候选，不重置线上版本。
- `python3 tests/e2e/batch.py --only home catalog upgrade` 初次 home 因本机 Chrome framework 启动失败，单独复跑通过。同步最新后台错误恢复后，在进程内用同一 batch.py 串行跑 home、catalog、upgrade 和关联 backfill（外层超时 660/350 秒，未改业务断言）：`pnpm build`、迁移、结构比对、升级恢复和四组浏览器全通过。`tests/e2e/translation-backfill.cjs` 从设置新增筹备日语，10 项、7 入队，锁、来源不明、旧英语和下架隔离，暂停关页再恢复，改原文重扫只新增 1 项。停用生成后导出再导入得到 STALE / OK / FORMAT，线上数量不变；320/1024/1920、键盘、空白包手填与关键键/变量门禁通过。发布包后语言仍未公开，匿名 404。旧中英文和 D2 恢复回归通过。
- `pnpm db:generate`、占位地址 `pnpm exec prisma validate`、`pnpm type-check`、`pnpm lint:check`（192 警告，0 错误）、`node scripts/check-storefront-i18n.cjs`（554）、`pnpm exec jest --runInBand --silent --testPathIgnorePatterns='\.integration\.test\.'`（302/302）、`openspec validate backfill-locale-content --strict`、`openspec validate --all --strict`（87/87）、diff/UTF-8 通过。
- 现有范围为在售商品、启用分类以及语言包模板手填和导入，不声称机器翻译整包。E1–E5 各自扩展登记后重验；未跑独立集成 Jest、真实供应商或生产。C1 待授权，跨项验收归 F3。
