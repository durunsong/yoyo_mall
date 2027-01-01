## ADDED Requirements

### Requirement: 可复现的依赖基线
项目 MUST 支持从锁文件安装、生成数据库客户端并构建，且不依赖生产凭据。

#### Scenario: 独立检出
- **WHEN** 开发者使用指定 Node 和 pnpm 执行安装、生成、类型检查、测试与构建
- **THEN** 工具链可工作，隔离数据库保留既有购物车唯一约束和交易行为

### Requirement: 可核对的模块与业务图
README MUST 以真实源码为依据解释架构、交易、运营和异常路径。

#### Scenario: 阅读和验证
- **WHEN** 读者打开 README 并跟随流程图和相对链接
- **THEN** 图可渲染，链接可解析，能区分已实现能力、条件启用与需人工复核的状态
