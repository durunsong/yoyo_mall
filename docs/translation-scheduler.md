# 服务端每分钟调度（默认未启用）

这是 [C2](https://github.com/durunsong/yoyo_mall/issues/144) 的短时 POST 客户端，不是另一套队列。合并文件不会执行请求。仅在 [整批验收](https://github.com/durunsong/yoyo_mall/pull/179) 版本、数据库迁移、预算和权限检查均就绪，生产目录阻断解除、获得部署及出站授权后，由受管调度主机配置。不要同时运行直连数据库的 `translation-worker.ts` 定时任务。浏览器和只能 GET 的定时器不适用。

1. 使用独立服务身份和 Node 22，部署 `scripts/translation-tick.mjs`。固定请求 `https://yoyo-mall.vercel.app/api/internal/translation-jobs`，不要用于预览站。服务端与调度进程由密钥管理系统注入同一个随机 `YOYO_TRANSLATION_TRIGGER`（建议 32 字节随机值转十六进制）；不进入命令参数、仓库、URL 或日志。调度机不需要数据库或翻译供应商密钥。
2. 在隔离环境完成合同测试 `node --test tests/translation-tick.test.mjs` 和 C2 的 `python3 tests/e2e/batch.py --only catalog`。生产启用前确保暂停提交、没有可领取的任务且服务策略关闭，先获批执行一次，预期 `processed=0 pending=0`，再由受管任务平台以项目根目录为工作目录配置以下两个字段（不是直接粘贴到个人 crontab）：

   - Cron：`* * * * *`，单实例，重叠跳过，超时 45 秒，不重试，不补跑。
   - 命令：`node scripts/translation-tick.mjs`，由平台对每次运行注入凭据。

3. 一次最多领取 10 项；`processed` 不是成功发布数，`pending` 是本次未完成缓存刷新数，不代表队列长度。非零退出立即告警；检查授权、最老任务、未知回执和刷新积压。超时或 5xx 不手工重发、重建或解冻任务。由下一轮按租约和服务端策略继续，未知回执必须先核实。
4. 回退先停计划、暂停提交，排空在途并核对回执、用量与审计，再撤销调度凭据；不要删除任务。恢复时重新做空跑验证。供应商授权、费用上限和市场发布是独立审批。
