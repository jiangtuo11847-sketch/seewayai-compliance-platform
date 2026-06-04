# UI 设计指南

> ℹ️ 本文档是设计**意图**层（why & what）。具体的 HSL / 字体栈 / 圆角值 / 间距值 / 动效时长落在 `client/src/styles/tailwind-theme.css`。
> 调整设计方向 → 改本文档；调整具体数值 → 改 CSS。

## 1. Design Archetype (设计原型)

### 1.1 内容理解

- **目标用户**: 企业运维与财务管理人员，日常高频使用，需要快速获取项目健康状态、成本数据和合规信息，追求高效决策
- **核心目的**: 多维度数据概览与管理，支持下钻分析和异常告警，帮助用户掌控项目整体状态
- **期望情绪**: 专业可靠、数据清晰、掌控感强
- **需避免的感受**: 视觉混乱、数据模糊、操作繁琐、廉价感

### 1.2 设计语言

- **Visual Signature**: 网格数据布局 + 卡片化信息区块 + 清晰层级对比 + 数据图表可视化 + 侧边栏持久导航
- **Emotional Tone**: 专业稳重 — 企业级管理平台，传递可靠可信的专业感
- **Design Style**: Grid 网格，契合数据密集型管理平台需求，清晰的网格线和区块分隔让数据组织更有条理
- **Application Type**: Admin（企业后台管理系统）

## 2. Design Principles (设计理念)

1. **数据优先**：所有装饰元素让位于数据展示，通过色块和间距而非复杂装饰建立视觉层次
2. **信息分层**：概览页面保持高信息密度，详情页面保留充足呼吸空间，概览看趋势，详情看细节
3. **操作直观**：主要操作始终可见，交互反馈清晰明确，减少用户认知负担

## 3. Color System (色彩系统)

### 3.1 配色方向

- **主色方向**: 沉稳深蓝，科技企业背景下传递专业、可信、稳定的气质，符合四维图新的品牌调性
- **明度倾向**: 浅色主题为主，适合长时间数据阅读和办公环境使用
- **饱和度策略**: 整体低饱和度克制，仅在关键操作和状态提醒使用高饱和色彩点睛
- **辅助色策略**: 采用邻近色系衍生语义色（成功绿、警告橙、错误红），保持整体视觉协调

### 3.2 主题颜色语义

采用 shadcn/ui 标准 token：`bg` / `card` / `foreground` / `muted` / `primary` / `accent` / `border`（含 `*-foreground` 配对）。token 定义与值见 `tailwind-theme.css`。

> 速查：可点击 → primary；正在交互 → accent；不可操作 → muted

### 3.3 Sidebar 颜色

采用独立 sidebar token（`--sidebar` / `--sidebar-foreground` / `--sidebar-accent` / `--sidebar-border`），与主内容区视觉分层。

- **基调方向**: 主色系深色变体，与主背景形成柔和对比，保持品牌一致性
- **激活态策略**: 左侧色条 + primary 文字 + sidebar-accent 背景，清晰标识当前页面

### 3.4 语义颜色

- 成功/正常/健康 = 柔和绿色，与主色调和谐，用于健康状态、完成状态、指标正常
- 警告/提醒/异常 = 暖橙色，用于即将到期、成本轻度偏离、亚健康状态
- 错误/危险/告警 = 红色，用于严重告警、已过期、成本重度偏离、不健康状态

## 4. Typography (字体排版)

- **Heading 方向**: 几何无衬线，字重对比强烈，清晰传递层级结构，专业现代
- **Body 方向**: 高可读无衬线，数据表格和数字部分采用等宽特性，提升数据可读性

## 5. Layout Strategy (布局策略)

### 5.1 结构方向

**导航策略**：功能模块较多，包含5个主要页面，需要持久导航方便快速切换 → 采用侧边栏布局。成本配置管理作为云成本管理页面的内置设置入口，不单独出现在主导航

**页面架构特征**：数据密集型后台管理系统，采用紧凑布局保证高信息密度，同时通过卡片分隔不同功能区块，保持视觉清晰。健康度大盘四维评分（合规性/稳定性/成本/项目财务）支持下钻跳转，云成本Top5图表支持点击下钻至账单详情

**全局项目筛选器**：页面顶部 header 区域放置项目下拉选择器，用户可切换"全部项目（总览）"或"单个项目"，所有页面数据随选择联动过滤

### 5.2 云成本下钻与配置

- **账单详情下钻**：Top5账号/资源类型图表点击后跳转至 `/cloud-cost/bill` 页面，通过 URL 查询参数传递筛选条件
- **账单导入**：`/cloud-cost/bill` 页面支持 Excel 批量导入（.xlsx/.xls），表头需含账号ID/资源类型/费用日期/金额/所属公司/成本中心
- **异常状态交互**：异常分析列表中待处理项支持内联下拉修改状态（已处理/已忽略），调用 API 更新
- **成本配置管理**：云成本管理页面内嵌设置入口（齿轮图标），点击跳转 `/cloud-cost/config` 页面，管理账号/标签映射规则和对象存储同步，支持 CRUD 操作
- **对象存储同步**：支持 AWS S3 和火山引擎 TOS 两种对象存储源，配置后系统每日9:00自动拉取CSV/Parquet账单文件导入。配置存储在 `cost_config_rule` 表（rule_type='storage_sync'），description JSON 含 provider 字段区分云厂商（aws_s3 / volcengine_tos）
- **数据库表**：`cost_config_rule` 存储映射规则和同步配置（rule_type 支持 account_mapping/tag_mapping/storage_sync/cmdb_connection/cmdb_field_mapping/cmdb_sync_config/health_connection/health_field_mapping/health_sync_config/compliance_connection/compliance_field_mapping/compliance_sync_config/alert_connection/alert_field_mapping/alert_sync_config）

### 5.2a CMDB 数据源配置

- **入口**：资产管理页面（/compliance-assets）的「数据源配置」标签页
- **连接配置**：配置第三方 CMDB API 连接（Base URL、认证方式、超时、分页），存储在 `cost_config_rule`（rule_type='cmdb_connection'），targetValue 存 JSON
- **字段映射**：配置本地资产表字段与 CMDB 字段的对应关系，按云资产/硬件资产分表，存储在 `cost_config_rule`（rule_type='cmdb_field_mapping'）
- **同步策略**：配置同步连接、API 路径、增量字段、项目关联规则、冲突策略、Cron 频率，存储在 `cost_config_rule`（rule_type='cmdb_sync_config'）
- **连接测试**：`POST /api/assets/cmdb/test-connection`，根据配置发起真实请求验证连通性
- **手动同步**：`POST /api/assets/cmdb/sync`，根据同步配置和字段映射从 CMDB 拉取数据并 upsert 到本地资产表
- **后端接口**：CRUD 在 `AssetController`（/api/assets/cmdb/*），同步逻辑在 `AssetService.syncCmdbAssets`

### 5.2b 数据源配置（健康度/合规告警/资源告警）

- **入口**：平台运营管理页面（/operation）底部的「数据源配置」卡片，支持概览/数据源两个视图切换
- **三个模块**：健康度数据源（工单系统API，同步SLA/MTTR等）、合规告警数据源（合规系统API）、资源告警数据源（Zabbix/Prometheus等监控系统API）
- **连接配置**：每个模块独立配置连接（Base URL、认证方式、超时、分页），存储在 `cost_config_rule`（rule_type='health_connection'/'compliance_connection'/'alert_connection'）
- **字段映射**：配置本地字段与远端字段的对应关系，存储在 `cost_config_rule`（rule_type='*_field_mapping'）
- **同步策略**：配置同步连接、API 路径、增量字段、项目关联、冲突策略、Cron 频率，存储在 `cost_config_rule`（rule_type='*_sync_config'）
- **连接测试**：`POST /api/platform/datasource/test-connection`，支持详细错误分析（URL解析/DNS/TCP/TLS/HTTP/响应解析 7步诊断）
- **手动同步**：`POST /api/platform/datasource/sync`，根据配置从第三方系统拉取数据并 upsert
- **后端接口**：CRUD 在 `PlatformController`（/api/platform/datasource/*），同步逻辑在 `PlatformService`

### 5.3 项目财务管理

- **财务概览**：项目管理主页顶部展示整体财务仪表盘，包括关键指标卡片（项目总数/逾期节点/即将到期/平均健康度）、项目财务健康度柱状图、最近预警列表。健康度评分基于收付款逾期率和人力成本燃尽率计算，点击可下钻至单项目详情
- **后端接口**：`GET /api/projects/finance-overview`（全局财务概览）、`GET /api/projects/:id/finance-alerts`、`GET /api/projects/:id/finance-records`、`POST /api/projects/:id/finance-nodes`、`PUT /api/projects/:id/finance-nodes/:financeId`
- **预警机制**：自动检测回款/付款逾期节点（计划日期已过但未完成）和偏离率超 20% 的异常，在项目详情面板顶部展示红色预警汇总
- **燃尽图**：人力成本采用标准燃尽图（剩余工时向下递减），含理想剩余线和实际剩余线对比
- **数据录入**：项目详情面板提供「录入」按钮，支持回款/付款节点和月度工时数据的新增
- **前端组件**：`FinanceOverviewSection`（全局仪表盘）+ `ProjectManagementPage`（列表+仪表盘）+ `ProjectDetailPanel`（详情+预警+图表）+ `FinanceNodeDialog`（数据录入）

### 5.4 项目权限体系

- 项目成员存储在 `project.members` jsonb 字段，结构为 `Array<{userId: string; role: 'viewer' | 'maintainer'}>`
- 全局项目筛选器 (`useProjectFilter` Context) 提供当前用户可见项目列表和选中项目状态
- 首页：选中"全部项目"时展示总负责人视角的总览数据，选中具体项目时展示该项目数据
- 子页面：API 请求自动附带 projectId 参数，实现项目维度筛选
- 权限配置：平台运营管理页内嵌 `ProjectPermissionManager` 组件，支持对每个项目配置成员及角色

### 5.5 独立 RBAC 角色权限

- **平台内置本地账号登录**，不依赖飞书身份体系；用户、角色、授权范围由平台自主管理
- 认证方式：服务端签发 HttpOnly Session Cookie，前端通过 `/api/auth/me` 获取当前用户状态
- 用户表：`app_user` 存储用户名、密码哈希、显示名、邮箱和状态；`app_role` 存储角色；`app_user_role` 存储用户-角色-作用域关系
- 三级角色体系：viewer（只读）、maintainer（维护者）、admin（管理员）
- **viewer**：查看所有数据和报表，无修改权限
- **maintainer**：创建/修改项目、处理告警和异常、导入账单、管理成本配置
- **admin**：拥有全部权限，包括证书管理
- 前端通过本地 `<CanRole>` 控制按钮/导航可见性，后端通过 `@CanRole` 限制写接口
- 权限管理入口：运维管理页的「用户与全局角色」「项目权限配置」，管理员可新增用户、启停用户、分配全局角色和项目成员角色
- 侧边栏 footer 提供退出登录按钮

### 5.6 响应式原则

- 移动端折叠导航为抽屉，桌面端显示完整侧边栏
- 内容区在大屏保持合理最大宽度，避免过度拉伸影响阅读体验
- 移动端单列展示数据表格（横向可滚动），桌面端多卡片并排展示指标概览
- 触摸设备增大可点击区域尺寸，提升操作体验

## 6. Visual Language (视觉语言)

**形态特征**（DNA 关键词）：

- **圆角倾向**: sharp
- **阴影倾向**: none
- **间距倾向**: compact

**装饰策略**：不使用额外装饰元素，通过网格线、色块分隔、合理留白建立视觉层次，保持极简专业风格

**动效原则**：快速干脆 — 短时长 + ease-out，传达高效专业的企业级体验

**可及性保障**：复杂背景需遮罩或文字投影；交互元素有明确视觉反馈

---

## Constraints（统一硬约束）

- ❌ AGENTS.md 内不出现硬编码 HSL / px / rem / 字体 import / 具体毫秒数 / 具体 Tailwind utility 类名；所有具体值由 `tailwind-theme.css` 落地
- ❌ `w-full` 让内容在大屏无限延伸；大屏内容贴边
- ❌ 混用深浅背景（深色 Header + 浅色内容）
- ❌ 页面看起来不完整（缺 Header、内容贴边、无合理留白）
- ❌ 图表配色与整体主色调不协调
- ❌ 未经用户要求使用深色主题
- ❌ 引入 Google Fonts；优先系统字体栈
- ❌ 纯黑 #000 / 纯白 #fff（极简风格除外）
- ❌ 导航使用透明背景
- **对比度约束**：正文 ≥ 4.5:1；大字号 ≥ 3:1
