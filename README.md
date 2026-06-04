# 四维图新合规项目管理平台

这是一个基于 React + Vite + NestJS + Drizzle ORM 的企业内部合规项目管理平台，覆盖管理驾驶舱、项目财务、资产、云成本、运维健康度、法规动态和 AI 合规问答等模块。

## 当前状态

代码已从 `/Users/zzl/Downloads/code.zip` 展开到当前工作区，并完成第一阶段生产化重构：

- 所有业务查询接口默认要求登录，避免未登录访问项目、资产、账单和运维数据。
- 后端启用全局 `ValidationPipe`，常用分页、日期、UUID、枚举查询参数改为 DTO 校验。
- 生产环境异常响应不再暴露 `stack` 和 `cause`。
- 请求/响应体日志默认关闭，新增敏感字段脱敏工具，避免 AK/SK、Token、Credential 等进入日志。
- 配置查询返回值会脱敏 JSON 描述中的密钥字段，更新时可保留已有密钥值。
- 补齐 `scripts/dev.sh`、`scripts/build.sh`、`scripts/lint.js` 和 precommit 脚本入口。
- 新增 `.env.example`，`.env` 已加入 `.gitignore`。
- 新增基础单元测试 `test/unit/redact.spec.ts` 覆盖脱敏逻辑。

## 本地运行

当前执行环境只有 `node`，没有 `npm`，因此依赖安装和构建需要在具备 npm 的环境中执行：

```bash
npm ci
npm run type:check
npm test
npm run build:prod
npm run dev
```

## 环境变量

复制 `.env.example` 到 `.env` 后填写实际配置：

```bash
cp .env.example .env
```

生产环境必须保持：

```env
LOG_REQUEST_BODY=false
LOG_RESPONSE_BODY=false
```

## 后续重构重点

1. 服务端项目级数据隔离：基于当前用户、项目负责人、项目成员和平台角色约束所有查询和写入。
2. 关键业务 DTO：继续替换 `Record<string, unknown>`，覆盖资产、合同证书、数据源配置和财务节点。
3. 凭证治理：将云厂商 AK/SK、CMDB Token、数据源 Credential 从通用 JSON 字段拆出，改为加密存储或密钥引用。
4. 数据模型治理：拆分 `project_member`、`finance_node`、`storage_sync_config`、`cloud_api_config`、`audit_log` 等表，并补迁移、外键、唯一约束和索引。
5. 模块拆分：将超大服务拆分为账单导入、对象存储同步、云资源同步、成本归因、优化检测、配置管理等独立服务。
6. 测试和 CI：补权限、账单导入、资产同步、财务节点、告警和配置保存的集成测试。
