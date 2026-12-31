# Tasks

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#140 B1 登记可翻译字段并盘点未上架草稿](https://github.com/durunsong/yoyo_mall/issues/140) · `YO-L10N-V1-B1` · `main`

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## 1. 先复现行为差异

- [x] 1.1 准备可复用的隔离数据：未上架带 SKU 商品、在售商品、停用品、人工旧译文；在售样本四项必译，两项已发布、一项回退、一项草稿。验证基线可重复初始化。
- [x] 1.2 先写并运行最小失败用例，断言「让有权编辑者按稳定字段盘点未上架内容，并单独统计公开资源的已发布翻译，不以回退或草稿补足覆盖率」；保留当前行为与 AC1 的具体差异，排除环境错误。

## 2. 实现并逐项回归

- [x] 2.1 为商品、分类、规格声明允许字段及风险、来源、必填与定位信息；验证禁止字段未出现在清单。
- [x] 2.2 实现受权单资源读取和分页扫描；对照查询记录验证单项不全库枚举、删除键失效。
- [x] 2.3 分离准备清单、固定包与公开统计，用样例适配验证 2/4、回退和旧值待确认。
- [x] 2.4 验证兼容与恢复：先为目录字段建立只读映射，核对旧在售分母；来源不明不自动推断。回退到旧统计时保留新标识和人工值。保留操作前后对照。

## 3. 实现入口测试并在隔离环境实跑

- [x] 3.1 实现 AC1 自动化：分别以管理员、普通账号和游客查询未上架与在售样本。预期：管理员能查未上架商品的可译字段，游客与普通用户不能查询草稿；公开分母仍为 4，完成 2，回退不冒充翻译。
- [x] 3.2 实现 AC2 自动化：重复扫描后改描述和库存、重排并删除规格，再提交旧结果。预期：重扫不重复，改描述只变该源版本；规格按稳定 ID 不串行，删除后旧任务不可写回。价格、库存、凭据、顾客信息及非文案内容不入清单。
- [x] 3.3 实现 AC3 自动化：接入样例资源，按 ID 定位缺项并记录扫描范围。预期：加一个样例资源仅声明适配即可获得缺译/过期统计与定位；按 ID 读写不逐条全库盘点，旧字段兼容读有回归。
- [x] 3.4 把上述用例接入 `tests/e2e/batch.py` 的对应分组，实际执行 `python3 tests/e2e/batch.py --only home catalog visibility`；从浏览器进入 `/admin/products` 新增/编辑 → `/admin/translations` → 定位字段；`/api/admin/translations?locale=en-US`。确认新增用例有执行记录。
- [x] 3.5 复核业务结果与失败路径：保存草稿后按 ID 盘点，重复扫描；改描述、调库存、重排规格、删除一个规格，再从缺译列表定位回编辑器。用新会话对照 AC1–AC3，留存旧中英文入口、键盘与窄屏证据。

## 4. 集成检查与交接

- [x] 4.1 运行 `pnpm type-check`、`pnpm lint:check`、`node scripts/check-storefront-i18n.cjs` 和 `openspec validate inventory-draft-translation-fields --strict`；若涉及数据模型，另跑 `pnpm exec prisma validate` 及隔离升级用例，核对所有退出状态。
- [x] 4.2 在交付记录中列出集成 SHA、依赖版本、命令、环境、数据、脱敏证据和未验项。只有实际通过的任务才可勾选，失败或仅模拟的检查单列。
