// ---- plugin:maintenance_expiry_alert_feishu_1 ----
// ============================================================
// 插件 maintenance_expiry_alert_feishu_1 (硬件资产维保到期飞书提醒) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export interface MaintenanceExpiryAlertFeishuOneInput {
  /** 硬件资产名称 */
  asset_name: string;
  /** 硬件资产编号 */
  asset_number?: string;
  /** 维保到期日期(YYYY-MM-DD格式) */
  expiry_date: string;
  /** 资产负责人用户ID */
  responsible_user_id: string;
}

/**
 * capabilityClient.load('maintenance_expiry_alert_feishu_1').call<MaintenanceExpiryAlertFeishuOneOutput>('send_feishu_message', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { success } = result;
 */
export interface MaintenanceExpiryAlertFeishuOneOutput {
  /** [object Object] */
  success: boolean;
}
// ---- end:maintenance_expiry_alert_feishu_1 ----

// ---- plugin:contract_certificate_expiration_reminder_1 ----
// ============================================================
// 插件 contract_certificate_expiration_reminder_1 (合同证书到期提醒) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export interface ContractCertificateExpirationReminderOneInput {
  /** 到期日期（YYYY-MM-DD格式） */
  expiration_date: string;
  /** 提前提醒天数 */
  remind_days: string;
  /** 接收提醒的用户ID列表 */
  receiver_user_ids: string[];
  /** 合同/证书名称 */
  certificate_name: string;
}

/**
 * capabilityClient.load('contract_certificate_expiration_reminder_1').call<ContractCertificateExpirationReminderOneOutput>('send_feishu_message', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { success } = result;
 */
export interface ContractCertificateExpirationReminderOneOutput {
  /** [object Object] */
  success: boolean;
}
// ---- end:contract_certificate_expiration_reminder_1 ----

// ---- plugin:cloud_cost_anomaly_analysis_1 ----
// ============================================================
// 插件 cloud_cost_anomaly_analysis_1 (云成本异常分析) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export interface CloudCostAnomalyAnalysisOneInput {
  /** 异常阈值设置，如费用涨幅百分比、超出预算比例等 */
  anomaly_threshold: string;
  /** 云成本数据，包含各服务费用、使用量、对比周期等信息 */
  cost_data: string;
}

/**
 * capabilityClient.load('cloud_cost_anomaly_analysis_1').call<CloudCostAnomalyAnalysisOneOutput>('textGenerate', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { content, response } = result;
 */
export interface CloudCostAnomalyAnalysisOneOutput {
  /** [object Object] */
  content: string;
  /** [object Object] */
  response?: string;
}
// ---- end:cloud_cost_anomaly_analysis_1 ----

// ---- plugin:regulatory_dynamic_search_1 ----
// ============================================================
// 插件 regulatory_dynamic_search_1 (法规动态搜索实例) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export interface RegulatoryDynamicSearchOneInput {
  /** 补充搜索关键词（可选） */
  additional_query?: string;
}

/**
 * capabilityClient.load('regulatory_dynamic_search_1').call<RegulatoryDynamicSearchOneOutput>('searchSummary', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { summary } = result;
 */
export interface RegulatoryDynamicSearchOneOutput {
  /** [object Object] */
  summary: string;
}
// ---- end:regulatory_dynamic_search_1 ----

// ---- plugin:ai_compliance_qa_automotive_cyber_1 ----
// ============================================================
// 插件 ai_compliance_qa_automotive_cyber_1 (AI合规问答助手) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export interface AiComplianceQaAutomotiveCyberOneInput {
  /** 用户提出的合规领域相关问题，可涉及车联网、自动驾驶、地理信息、网络安全等方向 */
  question: string;
}

/**
 * capabilityClient.load('ai_compliance_qa_automotive_cyber_1').call<AiComplianceQaAutomotiveCyberOneOutput>('textGenerate', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { content, response } = result;
 */
export interface AiComplianceQaAutomotiveCyberOneOutput {
  /** [object Object] */
  content: string;
  /** [object Object] */
  response?: string;
}
// ---- end:ai_compliance_qa_automotive_cyber_1 ----

// ---- plugin:contract_certificate_expiration_test_reminder_1 ----
// ============================================================
// 插件 contract_certificate_expiration_test_reminder_1 (合同/证书到期提醒测试通知) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export interface ContractCertificateExpirationTestReminderOneInput {
  /** 接收测试通知的用户ID列表 */
  receiver_user_ids: string[];
  /** 合同/证书名称 */
  certificate_name: string;
  /** 合同/证书到期日期 */
  expiration_date: string;
  /** 提前提醒天数 */
  remind_days: string;
}

/**
 * capabilityClient.load('contract_certificate_expiration_test_reminder_1').call<ContractCertificateExpirationTestReminderOneOutput>('send_feishu_message', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { success } = result;
 */
export interface ContractCertificateExpirationTestReminderOneOutput {
  /** [object Object] */
  success: boolean;
}
// ---- end:contract_certificate_expiration_test_reminder_1 ----