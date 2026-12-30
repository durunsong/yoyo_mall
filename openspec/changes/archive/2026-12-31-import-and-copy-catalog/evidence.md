## C6 · 批量导入导出并复制商品

目标 `main`（`bbf35959b6eddd831f654e921e5652aa15930ae2`）。先合 [C5 #114](https://github.com/durunsong/yoyo_mall/pull/114) 及其前置，集成基线 `82d4194a03de9406f25b404d7b73499d7063e7d8`。跨项验收归 [#56](https://github.com/durunsong/yoyo_mall/issues/56)。

- `/admin/products` 勾选后「导入与复制」使用 JSON v1，保留旧批量操作。每批最多 50 行、文件 2 MB；每行一件，包含原文、分类、销售国家、规格与属性、图片、双语内容和市场价。必填列缺失拒绝；可选文本、金额留空不清除。更新须保留稳定键、SKU、原币和结构；增删结构仍从商品编辑器操作。复制时填写全套新 SKU，重新映射关联，生成零库存草稿，不继承占用、交易、评价或预售；单品及批量发布均检查可售库存。
- `/api/products/bulk` 导出、预检、确认仅管理员可用。增量表 `20261230002100_catalog_transfers` 按操作人、批次与行键记录预检摘要和成功商品 ID。每件串行化事务复检源版本及文件摘要，成功行重放返回原 ID；冲突行重新导出核对，其他行可单独完成。无旧数据补录；隔离库 8a20ef2a7baa 旧迁移加在售样本，试迁移、回滚、重放与两次读取验证旧商品 USD 12、库存 7、预留 3 不变，回执表为空。回退应用保留增量表。
- 红灯为缺少模板与导入逻辑、旧批量接口对零库存复制品返回 200。`catalog.integration` 验证一行冲突另一行成功、最后写回执时人为触发数据库约束失败仍整体回滚，重试不重复。`tests/e2e/catalog-transfer.cjs` 从真实登录进入：双语双规格导出再选文件、定位重复 SKU、旧稿拒写、修正 USD 27 → 28、重复提交、手机宽度复制、原 SKU 和零库存上架被拒、补货后可见；访客和顾客导出被拒。初跑发现冲突后列表刷新卸载弹窗，改成后台刷新并复测。保留匿名样本供 #56 使用。
- 用户豁免 engineering-standards，无外部案例及 SHA。按仓库规范和安装版 Next 16.3.3 Route Handlers、Server and Client Components。沿用批量入口，不将嵌套模板压平到旧 CSV/Excel 组件。Node 22.23.2、pnpm 9.15.9、Prisma 5.22.0、隔离 PostgreSQL 18.1、Playwright 1.62.1 / Chrome；未访问生产或真实支付、OSS、邮件。
- `pnpm type-check`、`pnpm lint:check`（0 错 203 警告）、`node scripts/check-storefront-i18n.cjs`（531 处）、`python3 tests/e2e/batch.py --only jest catalog variant legacy reserve` 均退出 0。批次 7cc8ab5f2609 迁移对照、生产构建、301 项 Jest 和 4 组浏览器通过，隔离环境已清理。
