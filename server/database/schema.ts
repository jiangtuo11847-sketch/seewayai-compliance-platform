/* eslint-disable */
/** auto generated, do not edit */
import { pgTable, index, pgPolicy, uuid, varchar, jsonb, text, doublePrecision, integer, boolean, date, customType } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const userProfile = customType<{
  data: string;
  driverData: string;
}>({
  dataType() {
    return 'user_profile';
  },
  toDriver(value: string) {
    return sql`ROW(${value})::user_profile`;
  },
  fromDriver(value: string) {
    const [userId] = value.slice(1, -1).split(',');
    return userId.trim();
  },
});

export type FileAttachment = {
  bucket_id: string;
  file_path: string;
};

export const fileAttachment = customType<{
  data: FileAttachment;
  driverData: string;
}>({
  dataType() {
    return 'file_attachment';
  },
  toDriver(value: FileAttachment) {
    return sql`ROW(${value.bucket_id},${value.file_path})::file_attachment`;
  },
  fromDriver(value: string): FileAttachment {
    const [bucketId, filePath] = value.slice(1, -1).split(',');
    return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
  },
});

/** Escape single quotes in SQL string literals */
function escapeLiteral(str: string): string {
  return `'${str.replace(/'/g, "''")}'`;
}

export const userProfileArray = customType<{
  data: string[];
  driverData: string;
}>({
  dataType() {
    return 'user_profile[]';
  },
  toDriver(value: string[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::user_profile[]`;
    }
    const elements = value.map(id => `ROW(${escapeLiteral(id)})::user_profile`).join(',');
    return sql.raw(`ARRAY[${elements}]::user_profile[]`);
  },
  fromDriver(value: string): string[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => m.slice(1, -1).split(',')[0].trim());
  },
});

export const fileAttachmentArray = customType<{
  data: FileAttachment[];
  driverData: string;
}>({
  dataType() {
    return 'file_attachment[]';
  },
  toDriver(value: FileAttachment[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::file_attachment[]`;
    }
    const elements = value.map(f =>
      `ROW(${escapeLiteral(f.bucket_id)},${escapeLiteral(f.file_path)})::file_attachment`
    ).join(',');
    return sql.raw(`ARRAY[${elements}]::file_attachment[]`);
  },
  fromDriver(value: string): FileAttachment[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => {
      const [bucketId, filePath] = m.slice(1, -1).split(',');
      return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
    });
  },
});

export const customTimestamptz = customType<{
  data: Date;
  driverData: string;
  config: { precision?: number};
}>({
  dataType(config) {
    const precision = typeof config?.precision !== 'undefined'
      ? ` (${config.precision})`
      : '';
    return `timestamptz${precision}`;
  },
  toDriver(value: Date | string | number){
    if(value == null) return value as any;
    if (typeof value === 'number') {
      return new Date(value).toISOString();
    }
    if(typeof value === 'string') {
      return value;
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    throw new Error('Invalid timestamp value');
  },
  fromDriver(value: string | Date): Date {
    if(value instanceof Date) return value;
    return new Date(value);
  },
});

export const project = pgTable("project", {
  id: uuid().defaultRandom().notNull(),
  projectCode: varchar("project_code", { length: 255 }).notNull(),
  projectName: varchar("project_name", { length: 255 }).notNull(),
  status: varchar({ length: 255 }).default('planning'),
  startDate: customTimestamptz('start_date'),
  endDate: customTimestamptz('end_date'),
  owner: userProfile("owner"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
  /**
   * 项目成员及权限列表
   *
   * @type { Array<{userId: string; role: "viewer" | "maintainer"}> }
   */
  members: jsonb(),
  remark: text(),
}, (table) => [
  index("idx_project_owner").using("btree", sql`((owner).user_id)`),
  index("idx_project_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const projectFinance = pgTable("project_finance", {
  id: uuid().defaultRandom().notNull(),
  projectId: uuid("project_id").notNull(),
  financeType: varchar("finance_type", { length: 255 }).notNull(),
  supplierName: varchar("supplier_name", { length: 255 }),
  /**
   * @type { cycleDays: number; batches: Array<{node: string; ratio: number}> }
   */
  config: jsonb(),
  /**
   * @type { nodes: Array<{date: string; amount: number}> }
   */
  plannedProgress: jsonb("planned_progress"),
  /**
   * @type { nodes: Array<{date: string; amount: number; status: string}> }
   */
  actualProgress: jsonb("actual_progress"),
  deviationRate: doublePrecision("deviation_rate").default(0),
  month: varchar({ length: 255 }),
  plannedHours: doublePrecision("planned_hours").default(0),
  actualHours: doublePrecision("actual_hours").default(0),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("idx_project_finance_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  index("idx_project_finance_type").using("btree", table.financeType.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const cloudAsset = pgTable("cloud_asset", {
  id: uuid().defaultRandom().notNull(),
  resourceId: varchar("resource_id", { length: 255 }).notNull(),
  resourceName: varchar("resource_name", { length: 255 }).notNull(),
  type: varchar({ length: 255 }).notNull(),
  vendor: varchar({ length: 255 }).notNull(),
  accountId: varchar("account_id", { length: 255 }),
  sourceSystem: varchar("source_system", { length: 255 }),
  externalId: varchar("external_id", { length: 255 }),
  lifecycleStage: varchar("lifecycle_stage", { length: 255 }),
  lastDiscoveredAt: customTimestamptz('last_discovered_at'),
  lastActiveAt: customTimestamptz('last_active_at'),
  region: varchar({ length: 255 }),
  availabilityZone: varchar("availability_zone", { length: 255 }),
  vpcId: varchar("vpc_id", { length: 255 }),
  subnetId: varchar("subnet_id", { length: 255 }),
  privateIp: varchar("private_ip", { length: 255 }),
  publicIp: varchar("public_ip", { length: 255 }),
  instanceSpec: varchar("instance_spec", { length: 255 }),
  businessSystem: varchar("business_system", { length: 255 }),
  department: varchar({ length: 255 }),
  maintainer: userProfile("maintainer"),
  supplierName: varchar("supplier_name", { length: 255 }),
  supplierContact: varchar("supplier_contact", { length: 255 }),
  belongCompany: varchar("belong_company", { length: 255 }),
  costCenter: varchar("cost_center", { length: 255 }),
  billingAccountId: varchar("billing_account_id", { length: 255 }),
  budgetCode: varchar("budget_code", { length: 255 }),
  contractName: varchar("contract_name", { length: 255 }),
  contractNo: varchar("contract_no", { length: 255 }),
  contractExpireDate: customTimestamptz('contract_expire_date'),
  certificateName: varchar("certificate_name", { length: 255 }),
  certificateNo: varchar("certificate_no", { length: 255 }),
  certificateExpireDate: customTimestamptz('certificate_expire_date'),
  licenseName: varchar("license_name", { length: 255 }),
  licenseNo: varchar("license_no", { length: 255 }),
  licenseExpireDate: customTimestamptz('license_expire_date'),
  maintenanceVendor: varchar("maintenance_vendor", { length: 255 }),
  maintenanceLevel: varchar("maintenance_level", { length: 255 }),
  maintenanceExpireDate: customTimestamptz('maintenance_expire_date'),
  riskLevel: varchar("risk_level", { length: 255 }),
  riskReason: text("risk_reason"),
  isSensitive: boolean("is_sensitive").default(false),
  dataCategory: varchar("data_category", { length: 255 }),
  dataPurpose: varchar("data_purpose", { length: 255 }),
  isCrossBorder: boolean("is_cross_border").default(false),
  isExternallyShared: boolean("is_externally_shared").default(false),
  complianceTags: jsonb("compliance_tags"),
  owner: userProfile("owner"),
  status: varchar({ length: 255 }).default('running'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
  projectId: uuid("project_id"),
}, (table) => [
  index("idx_cloud_asset_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  index("idx_cloud_asset_type").using("btree", table.type.asc().nullsLast().op("text_ops")),
  index("idx_cloud_asset_vendor").using("btree", table.vendor.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const complianceAlert = pgTable("compliance_alert", {
  id: uuid().defaultRandom().notNull(),
  alertType: varchar("alert_type", { length: 255 }).notNull(),
  alertTime: customTimestamptz('alert_time').default(sql`CURRENT_TIMESTAMP`),
  level: varchar({ length: 255 }).default('medium'),
  content: text(),
  status: varchar({ length: 255 }).default('pending'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
  projectId: uuid("project_id"),
}, (table) => [
  index("idx_compliance_alert_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  index("idx_compliance_alert_time").using("btree", table.alertTime.asc().nullsLast().op("timestamptz_ops")),
  index("idx_compliance_alert_type").using("btree", table.alertType.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const hardwareAsset = pgTable("hardware_asset", {
  id: uuid().defaultRandom().notNull(),
  assetCode: varchar("asset_code", { length: 255 }).notNull(),
  assetName: varchar("asset_name", { length: 255 }).notNull(),
  type: varchar({ length: 255 }).notNull(),
  sourceSystem: varchar("source_system", { length: 255 }),
  externalId: varchar("external_id", { length: 255 }),
  lifecycleStage: varchar("lifecycle_stage", { length: 255 }),
  lastDiscoveredAt: customTimestamptz('last_discovered_at'),
  lastActiveAt: customTimestamptz('last_active_at'),
  location: varchar({ length: 255 }),
  manufacturer: varchar({ length: 255 }),
  model: varchar({ length: 255 }),
  serialNumber: varchar("serial_number", { length: 255 }),
  businessSystem: varchar("business_system", { length: 255 }),
  department: varchar({ length: 255 }),
  maintainer: userProfile("maintainer"),
  supplierName: varchar("supplier_name", { length: 255 }),
  supplierContact: varchar("supplier_contact", { length: 255 }),
  contractName: varchar("contract_name", { length: 255 }),
  contractNo: varchar("contract_no", { length: 255 }),
  contractExpireDate: customTimestamptz('contract_expire_date'),
  certificateName: varchar("certificate_name", { length: 255 }),
  certificateNo: varchar("certificate_no", { length: 255 }),
  certificateExpireDate: customTimestamptz('certificate_expire_date'),
  licenseName: varchar("license_name", { length: 255 }),
  licenseNo: varchar("license_no", { length: 255 }),
  licenseExpireDate: customTimestamptz('license_expire_date'),
  maintenanceVendor: varchar("maintenance_vendor", { length: 255 }),
  maintenanceLevel: varchar("maintenance_level", { length: 255 }),
  riskLevel: varchar("risk_level", { length: 255 }),
  riskReason: text("risk_reason"),
  isSensitive: boolean("is_sensitive").default(false),
  dataCategory: varchar("data_category", { length: 255 }),
  complianceTags: jsonb("compliance_tags"),
  purchaseDate: customTimestamptz('purchase_date'),
  maintenanceExpireDate: customTimestamptz('maintenance_expire_date'),
  status: varchar({ length: 255 }).default('in_use'),
  owner: userProfile("owner"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
  projectId: uuid("project_id"),
}, (table) => [
  index("idx_hardware_asset_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  index("idx_hardware_asset_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
  index("idx_hardware_asset_type").using("btree", table.type.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const costConfigRule = pgTable("cost_config_rule", {
  id: uuid().defaultRandom().notNull(),
  ruleType: varchar("rule_type", { length: 255 }).notNull(),
  dimension: varchar({ length: 255 }).notNull(),
  sourceKey: varchar("source_key", { length: 255 }).notNull(),
  targetValue: varchar("target_value", { length: 255 }).notNull(),
  description: text(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("idx_cost_config_rule_dimension").using("btree", table.dimension.asc().nullsLast().op("text_ops")),
  index("idx_cost_config_rule_type").using("btree", table.ruleType.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const contractCertificate = pgTable("contract_certificate", {
  id: uuid().defaultRandom().notNull(),
  type: varchar({ length: 255 }).notNull(),
  name: varchar({ length: 255 }).notNull(),
  expireDate: customTimestamptz('expire_date'),
  remindDays: integer("remind_days").default(30),
  /**
   * @type string[] 接收人用户ID列表
   */
  receiverUsers: jsonb("receiver_users"),
  status: varchar({ length: 255 }).default('valid'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
  remark: text(),
  projectId: uuid("project_id"),
}, (table) => [
  index("idx_contract_cert_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  index("idx_contract_cert_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
  index("idx_contract_cert_type").using("btree", table.type.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const resourceAlert = pgTable("resource_alert", {
  id: uuid().defaultRandom().notNull(),
  resourceName: varchar("resource_name", { length: 255 }).notNull(),
  resourceType: varchar("resource_type", { length: 255 }).notNull(),
  alertLevel: varchar("alert_level", { length: 255 }).default('warning').notNull(),
  alertContent: text("alert_content"),
  status: varchar({ length: 255 }).default('firing'),
  alertTime: customTimestamptz('alert_time').default(sql`CURRENT_TIMESTAMP`),
  resolvedTime: customTimestamptz('resolved_time'),
  projectId: uuid("project_id"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("idx_resource_alert_level").using("btree", table.alertLevel.asc().nullsLast().op("text_ops")),
  index("idx_resource_alert_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  index("idx_resource_alert_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
  index("idx_resource_alert_time").using("btree", table.alertTime.asc().nullsLast().op("timestamptz_ops")),
  index("idx_resource_alert_type").using("btree", table.resourceType.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const platformHealth = pgTable("platform_health", {
  id: uuid().defaultRandom().notNull(),
  resourceType: varchar("resource_type", { length: 255 }).notNull(),
  score: doublePrecision().default(0),
  slaAvailability: doublePrecision("sla_availability").default(0),
  slaReachRate: doublePrecision("sla_reach_rate").default(0),
  mttr: doublePrecision().default(0),
  statisticDate: varchar("statistic_date", { length: 255 }).notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
  ticketType: varchar("ticket_type", { length: 255 }),
  projectId: uuid("project_id"),
  responseTime: doublePrecision("response_time").default(0),
}, (table) => [
  index("idx_platform_health_date").using("btree", table.statisticDate.asc().nullsLast().op("text_ops")),
  index("idx_platform_health_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const cloudCost = pgTable("cloud_cost", {
  id: uuid().defaultRandom().notNull(),
  accountId: varchar("account_id", { length: 255 }),
  resourceType: varchar("resource_type", { length: 255 }),
  costDate: varchar("cost_date", { length: 255 }).notNull(),
  amount: doublePrecision().default(0),
  belongCompany: varchar("belong_company", { length: 255 }),
  costCenter: varchar("cost_center", { length: 255 }),
  owner: varchar({ length: 255 }),
  isAnomaly: boolean("is_anomaly").default(false),
  anomalyRate: doublePrecision("anomaly_rate").default(0),
  suggest: text(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
  projectId: uuid("project_id"),
  invoiceId: varchar("invoice_id", { length: 255 }),
  payerAccountId: varchar("payer_account_id", { length: 255 }),
  linkedAccountId: varchar("linked_account_id", { length: 255 }),
  linkedAccountName: varchar("linked_account_name", { length: 255 }),
  recordType: varchar("record_type", { length: 255 }),
  productCode: varchar("product_code", { length: 255 }),
  productName: varchar("product_name", { length: 255 }),
  usageType: varchar("usage_type", { length: 255 }),
  itemDescription: text("item_description"),
  usageQuantity: doublePrecision("usage_quantity").default(0),
  costBeforeTax: doublePrecision("cost_before_tax").default(0),
  credits: doublePrecision().default(0),
  taxAmount: doublePrecision("tax_amount").default(0),
  taxType: varchar("tax_type", { length: 255 }),
  totalCost: doublePrecision("total_cost").default(0),
  currencyCode: varchar("currency_code", { length: 255 }).default('CNY'),
  anomalyStatus: text("anomaly_status").default('pending'),
}, (table) => [
  index("idx_cloud_cost_account").using("btree", table.accountId.asc().nullsLast().op("text_ops")),
  index("idx_cloud_cost_billing_period").using("btree", table.costDate.asc().nullsLast().op("text_ops")),
  index("idx_cloud_cost_date").using("btree", table.costDate.asc().nullsLast().op("text_ops")),
  index("idx_cloud_cost_linked_account").using("btree", table.linkedAccountId.asc().nullsLast().op("text_ops")),
  index("idx_cloud_cost_product_code").using("btree", table.productCode.asc().nullsLast().op("text_ops")),
  index("idx_cloud_cost_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const regulationUpdate = pgTable("regulation_update", {
  id: uuid().defaultRandom().notNull(),
  title: varchar({ length: 255 }).notNull(),
  category: varchar({ length: 255 }).notNull(),
  summary: text(),
  sourceUrl: text("source_url"),
  publishDate: varchar("publish_date", { length: 255 }),
  status: varchar({ length: 255 }).default('active'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("idx_regulation_category").using("btree", table.category.asc().nullsLast().op("text_ops")),
  index("idx_regulation_date").using("btree", table.publishDate.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const costOptimization = pgTable("cost_optimization", {
  id: uuid().defaultRandom().notNull(),
  productCode: varchar("product_code", { length: 255 }),
  productName: varchar("product_name", { length: 255 }),
  category: varchar({ length: 255 }).notNull(),
  currentSpec: text("current_spec"),
  recommendedSpec: text("recommended_spec"),
  monthlyCostBefore: doublePrecision("monthly_cost_before").default(0),
  monthlyCostAfter: doublePrecision("monthly_cost_after").default(0),
  monthlySavings: doublePrecision("monthly_savings").default(0),
  suggestion: text(),
  status: varchar({ length: 255 }).default('pending'),
  projectId: uuid("project_id"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("idx_cost_optimization_category").using("btree", table.category.asc().nullsLast().op("text_ops")),
  index("idx_cost_optimization_product").using("btree", table.productCode.asc().nullsLast().op("text_ops")),
  index("idx_cost_optimization_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  index("idx_cost_optimization_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const industryDynamic = pgTable("industry_dynamic", {
  id: uuid().defaultRandom().notNull(),
  title: text().notNull(),
  category: varchar({ length: 255 }).default('other').notNull(),
  dynamicType: varchar("dynamic_type", { length: 255 }).default('industry_news').notNull(),
  summary: text(),
  sourceUrl: text("source_url"),
  publishDate: date("publish_date"),
  status: varchar({ length: 255 }).default('active'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("idx_industry_dynamic_category").using("btree", table.category.asc().nullsLast().op("text_ops")),
  index("idx_industry_dynamic_publish_date").using("btree", table.publishDate.desc().nullsFirst().op("date_ops")),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const resourceUtilization = pgTable("resource_utilization", {
  id: uuid().defaultRandom().notNull(),
  resourceId: varchar("resource_id", { length: 255 }).notNull(),
  resourceName: varchar("resource_name", { length: 255 }),
  resourceType: varchar("resource_type", { length: 255 }),
  vendor: varchar({ length: 255 }).default('AWS'),
  instanceType: varchar("instance_type", { length: 255 }),
  region: varchar({ length: 255 }),
  cpuAvg7D: doublePrecision("cpu_avg_7d").default(0),
  cpuAvg30D: doublePrecision("cpu_avg_30d").default(0),
  cpuMax7D: doublePrecision("cpu_max_7d").default(0),
  memoryAvg7D: doublePrecision("memory_avg_7d").default(0),
  memoryAvg30D: doublePrecision("memory_avg_30d").default(0),
  networkIn7D: doublePrecision("network_in_7d").default(0),
  networkOut7D: doublePrecision("network_out_7d").default(0),
  riCoverage: varchar("ri_coverage", { length: 255 }).default('on_demand'),
  spCoverage: varchar("sp_coverage", { length: 255 }).default('none'),
  status: varchar({ length: 255 }).default('running'),
  projectId: uuid("project_id"),
  dataSource: varchar("data_source", { length: 255 }).default('api'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("idx_res_util_project").using("btree", table.projectId.asc().nullsLast().op("uuid_ops")),
  index("idx_res_util_resource_id").using("btree", table.resourceId.asc().nullsLast().op("text_ops")),
  index("idx_res_util_type").using("btree", table.resourceType.asc().nullsLast().op("text_ops")),
  index("idx_res_util_vendor").using("btree", table.vendor.asc().nullsLast().op("text_ops")),
  pgPolicy("修改全部数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"], using: sql`true` }),
  pgPolicy("查看全部数据", { as: "permissive", for: "select", to: ["anon_workspace_aadkamkthckbu", "authenticated_workspace_aadkamkthckbu"] }),
  pgPolicy("service_role_bypass_policy", { as: "permissive", for: "all", to: ["service_role_workspace_aadkamkthckbu"] }),
  pgPolicy("修改本人数据", { as: "permissive", for: "all", to: ["authenticated_workspace_aadkamkthckbu"] }),
]);

export const appUser = pgTable("app_user", {
  id: uuid().defaultRandom().notNull(),
  username: varchar({ length: 255 }).notNull(),
  passwordHash: varchar("password_hash", { length: 512 }),
  displayName: varchar("display_name", { length: 255 }).notNull(),
  email: varchar({ length: 255 }),
  status: varchar({ length: 255 }).default('active').notNull(),
  modulePermissions: jsonb("module_permissions").default([]).notNull(),
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
  index("idx_app_user_username").using("btree", table.username.asc().nullsLast().op("text_ops")),
  index("idx_app_user_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
]);

export const appRole = pgTable("app_role", {
  id: uuid().defaultRandom().notNull(),
  roleKey: varchar("role_key", { length: 255 }).notNull(),
  roleName: varchar("role_name", { length: 255 }).notNull(),
  description: text(),
  builtIn: boolean("built_in").default(false).notNull(),
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: customTimestamptz('_updated_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
  index("idx_app_role_key").using("btree", table.roleKey.asc().nullsLast().op("text_ops")),
]);

export const appUserRole = pgTable("app_user_role", {
  id: uuid().defaultRandom().notNull(),
  userId: uuid("user_id").notNull(),
  roleId: uuid("role_id").notNull(),
  scopeType: varchar("scope_type", { length: 255 }).default('global').notNull(),
  scopeId: uuid("scope_id"),
  createdAt: customTimestamptz('_created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
  index("idx_app_user_role_user").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
  index("idx_app_user_role_role").using("btree", table.roleId.asc().nullsLast().op("uuid_ops")),
  index("idx_app_user_role_scope").using("btree", table.scopeType.asc().nullsLast().op("text_ops"), table.scopeId.asc().nullsLast().op("uuid_ops")),
]);

// table aliases
export const cloudAssetTable = cloudAsset;
export const cloudCostTable = cloudCost;
export const complianceAlertTable = complianceAlert;
export const contractCertificateTable = contractCertificate;
export const costConfigRuleTable = costConfigRule;
export const costOptimizationTable = costOptimization;
export const hardwareAssetTable = hardwareAsset;
export const industryDynamicTable = industryDynamic;
export const platformHealthTable = platformHealth;
export const projectTable = project;
export const projectFinanceTable = projectFinance;
export const regulationUpdateTable = regulationUpdate;
export const resourceAlertTable = resourceAlert;
export const resourceUtilizationTable = resourceUtilization;
export const appUserTable = appUser;
export const appRoleTable = appRole;
export const appUserRoleTable = appUserRole;
