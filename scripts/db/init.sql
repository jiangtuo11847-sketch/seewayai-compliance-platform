CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_profile') THEN
    CREATE TYPE user_profile AS (user_id text);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'file_attachment') THEN
    CREATE TYPE file_attachment AS (bucket_id text, file_path text);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS app_user (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username varchar(255) NOT NULL UNIQUE,
  password_hash varchar(512),
  display_name varchar(255) NOT NULL,
  email varchar(255),
  status varchar(255) DEFAULT 'active' NOT NULL,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE app_user ADD COLUMN IF NOT EXISTS password_hash varchar(512);
ALTER TABLE app_user ADD COLUMN IF NOT EXISTS module_permissions jsonb DEFAULT '[]'::jsonb NOT NULL;

CREATE TABLE IF NOT EXISTS app_role (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_key varchar(255) NOT NULL UNIQUE,
  role_name varchar(255) NOT NULL,
  description text,
  built_in boolean DEFAULT false NOT NULL,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS app_user_role (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES app_role(id) ON DELETE CASCADE,
  scope_type varchar(255) DEFAULT 'global' NOT NULL,
  scope_id uuid,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  UNIQUE (user_id, role_id, scope_type, scope_id)
);

CREATE TABLE IF NOT EXISTS project (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code varchar(255) NOT NULL,
  project_name varchar(255) NOT NULL,
  status varchar(255) DEFAULT 'planning',
  start_date timestamptz,
  end_date timestamptz,
  owner user_profile,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile,
  members jsonb,
  remark text
);

CREATE TABLE IF NOT EXISTS project_finance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  finance_type varchar(255) NOT NULL,
  supplier_name varchar(255),
  config jsonb,
  planned_progress jsonb,
  actual_progress jsonb,
  deviation_rate double precision DEFAULT 0,
  month varchar(255),
  planned_hours double precision DEFAULT 0,
  actual_hours double precision DEFAULT 0,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile
);

CREATE TABLE IF NOT EXISTS cloud_asset (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id varchar(255) NOT NULL,
  resource_name varchar(255) NOT NULL,
  type varchar(255) NOT NULL,
  vendor varchar(255) NOT NULL,
  account_id varchar(255),
  belong_company varchar(255),
  cost_center varchar(255),
  owner user_profile,
  status varchar(255) DEFAULT 'running',
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile,
  project_id uuid
);

CREATE TABLE IF NOT EXISTS compliance_alert (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_type varchar(255) NOT NULL,
  alert_time timestamptz DEFAULT CURRENT_TIMESTAMP,
  level varchar(255) DEFAULT 'medium',
  content text,
  status varchar(255) DEFAULT 'pending',
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile,
  project_id uuid
);

CREATE TABLE IF NOT EXISTS hardware_asset (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_code varchar(255) NOT NULL,
  asset_name varchar(255) NOT NULL,
  type varchar(255) NOT NULL,
  purchase_date timestamptz,
  maintenance_expire_date timestamptz,
  status varchar(255) DEFAULT 'in_use',
  owner user_profile,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile,
  project_id uuid
);

CREATE TABLE IF NOT EXISTS cost_config_rule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_type varchar(255) NOT NULL,
  dimension varchar(255) NOT NULL,
  source_key varchar(255) NOT NULL,
  target_value text NOT NULL,
  description text,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile
);

ALTER TABLE cost_config_rule ALTER COLUMN target_value TYPE text;

ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS source_system varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS external_id varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS lifecycle_stage varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS last_discovered_at timestamptz;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS last_active_at timestamptz;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS region varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS availability_zone varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS vpc_id varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS subnet_id varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS private_ip varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS public_ip varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS instance_spec varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS business_system varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS department varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS maintainer user_profile;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS billing_account_id varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS budget_code varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS supplier_name varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS supplier_contact varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS contract_name varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS contract_no varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS contract_expire_date timestamptz;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS certificate_name varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS certificate_no varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS certificate_expire_date timestamptz;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS license_name varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS license_no varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS license_expire_date timestamptz;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS maintenance_vendor varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS maintenance_level varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS maintenance_expire_date timestamptz;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS risk_level varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS risk_reason text;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS is_sensitive boolean DEFAULT false;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS data_category varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS data_purpose varchar(255);
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS is_cross_border boolean DEFAULT false;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS is_externally_shared boolean DEFAULT false;
ALTER TABLE cloud_asset ADD COLUMN IF NOT EXISTS compliance_tags jsonb;

ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS source_system varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS external_id varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS lifecycle_stage varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS last_discovered_at timestamptz;
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS last_active_at timestamptz;
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS location varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS manufacturer varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS model varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS serial_number varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS business_system varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS department varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS maintainer user_profile;
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS supplier_name varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS supplier_contact varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS contract_name varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS contract_no varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS contract_expire_date timestamptz;
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS certificate_name varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS certificate_no varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS certificate_expire_date timestamptz;
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS license_name varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS license_no varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS license_expire_date timestamptz;
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS maintenance_vendor varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS maintenance_level varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS risk_level varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS risk_reason text;
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS is_sensitive boolean DEFAULT false;
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS data_category varchar(255);
ALTER TABLE hardware_asset ADD COLUMN IF NOT EXISTS compliance_tags jsonb;

CREATE TABLE IF NOT EXISTS contract_certificate (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type varchar(255) NOT NULL,
  name varchar(255) NOT NULL,
  expire_date timestamptz,
  remind_days integer DEFAULT 30,
  receiver_users jsonb,
  status varchar(255) DEFAULT 'valid',
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile,
  remark text,
  project_id uuid
);

CREATE TABLE IF NOT EXISTS resource_alert (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_name varchar(255) NOT NULL,
  resource_type varchar(255) NOT NULL,
  alert_level varchar(255) DEFAULT 'warning' NOT NULL,
  alert_content text,
  status varchar(255) DEFAULT 'firing',
  alert_time timestamptz DEFAULT CURRENT_TIMESTAMP,
  resolved_time timestamptz,
  project_id uuid,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile
);

CREATE TABLE IF NOT EXISTS platform_health (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_type varchar(255) NOT NULL,
  score double precision DEFAULT 0,
  sla_availability double precision DEFAULT 0,
  sla_reach_rate double precision DEFAULT 0,
  mttr double precision DEFAULT 0,
  statistic_date varchar(255) NOT NULL,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile,
  ticket_type varchar(255),
  project_id uuid,
  response_time double precision DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cloud_cost (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id varchar(255),
  resource_type varchar(255),
  cost_date varchar(255) NOT NULL,
  amount double precision DEFAULT 0,
  belong_company varchar(255),
  cost_center varchar(255),
  owner varchar(255),
  is_anomaly boolean DEFAULT false,
  anomaly_rate double precision DEFAULT 0,
  suggest text,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile,
  project_id uuid,
  invoice_id varchar(255),
  payer_account_id varchar(255),
  linked_account_id varchar(255),
  linked_account_name varchar(255),
  record_type varchar(255),
  product_code varchar(255),
  product_name varchar(255),
  usage_type varchar(255),
  item_description text,
  usage_quantity double precision DEFAULT 0,
  cost_before_tax double precision DEFAULT 0,
  credits double precision DEFAULT 0,
  tax_amount double precision DEFAULT 0,
  tax_type varchar(255),
  total_cost double precision DEFAULT 0,
  currency_code varchar(255) DEFAULT 'CNY',
  anomaly_status text DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS regulation_update (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(255) NOT NULL,
  category varchar(255) NOT NULL,
  summary text,
  source_url text,
  publish_date varchar(255),
  status varchar(255) DEFAULT 'active',
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile
);

CREATE TABLE IF NOT EXISTS cost_optimization (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code varchar(255),
  product_name varchar(255),
  category varchar(255) NOT NULL,
  current_spec text,
  recommended_spec text,
  monthly_cost_before double precision DEFAULT 0,
  monthly_cost_after double precision DEFAULT 0,
  monthly_savings double precision DEFAULT 0,
  suggestion text,
  status varchar(255) DEFAULT 'pending',
  project_id uuid,
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile
);

CREATE TABLE IF NOT EXISTS industry_dynamic (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category varchar(255) DEFAULT 'other' NOT NULL,
  dynamic_type varchar(255) DEFAULT 'industry_news' NOT NULL,
  summary text,
  source_url text,
  publish_date date,
  status varchar(255) DEFAULT 'active',
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile
);

CREATE TABLE IF NOT EXISTS resource_utilization (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id varchar(255) NOT NULL,
  resource_name varchar(255),
  resource_type varchar(255),
  vendor varchar(255) DEFAULT 'AWS',
  instance_type varchar(255),
  region varchar(255),
  cpu_avg_7d double precision DEFAULT 0,
  cpu_avg_30d double precision DEFAULT 0,
  cpu_max_7d double precision DEFAULT 0,
  memory_avg_7d double precision DEFAULT 0,
  memory_avg_30d double precision DEFAULT 0,
  network_in_7d double precision DEFAULT 0,
  network_out_7d double precision DEFAULT 0,
  ri_coverage varchar(255) DEFAULT 'on_demand',
  sp_coverage varchar(255) DEFAULT 'none',
  status varchar(255) DEFAULT 'running',
  project_id uuid,
  data_source varchar(255) DEFAULT 'api',
  _created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _created_by user_profile,
  _updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  _updated_by user_profile
);

CREATE INDEX IF NOT EXISTS idx_project_owner ON project (((owner).user_id));
CREATE INDEX IF NOT EXISTS idx_app_user_username ON app_user (username);
CREATE INDEX IF NOT EXISTS idx_app_user_status ON app_user (status);
CREATE INDEX IF NOT EXISTS idx_app_role_key ON app_role (role_key);
CREATE INDEX IF NOT EXISTS idx_app_user_role_user ON app_user_role (user_id);
CREATE INDEX IF NOT EXISTS idx_app_user_role_role ON app_user_role (role_id);
CREATE INDEX IF NOT EXISTS idx_app_user_role_scope ON app_user_role (scope_type, scope_id);
CREATE INDEX IF NOT EXISTS idx_project_status ON project (status);
CREATE INDEX IF NOT EXISTS idx_project_finance_project ON project_finance (project_id);
CREATE INDEX IF NOT EXISTS idx_project_finance_type ON project_finance (finance_type);
CREATE INDEX IF NOT EXISTS idx_cloud_asset_project ON cloud_asset (project_id);
CREATE INDEX IF NOT EXISTS idx_cloud_asset_type ON cloud_asset (type);
CREATE INDEX IF NOT EXISTS idx_cloud_asset_vendor ON cloud_asset (vendor);
CREATE INDEX IF NOT EXISTS idx_compliance_alert_project ON compliance_alert (project_id);
CREATE INDEX IF NOT EXISTS idx_compliance_alert_time ON compliance_alert (alert_time);
CREATE INDEX IF NOT EXISTS idx_compliance_alert_type ON compliance_alert (alert_type);
CREATE INDEX IF NOT EXISTS idx_hardware_asset_project ON hardware_asset (project_id);
CREATE INDEX IF NOT EXISTS idx_hardware_asset_status ON hardware_asset (status);
CREATE INDEX IF NOT EXISTS idx_hardware_asset_type ON hardware_asset (type);
CREATE INDEX IF NOT EXISTS idx_cost_config_rule_dimension ON cost_config_rule (dimension);
CREATE INDEX IF NOT EXISTS idx_cost_config_rule_type ON cost_config_rule (rule_type);
CREATE INDEX IF NOT EXISTS idx_contract_cert_project ON contract_certificate (project_id);
CREATE INDEX IF NOT EXISTS idx_contract_cert_status ON contract_certificate (status);
CREATE INDEX IF NOT EXISTS idx_contract_cert_type ON contract_certificate (type);
CREATE INDEX IF NOT EXISTS idx_resource_alert_level ON resource_alert (alert_level);
CREATE INDEX IF NOT EXISTS idx_resource_alert_project ON resource_alert (project_id);
CREATE INDEX IF NOT EXISTS idx_resource_alert_status ON resource_alert (status);
CREATE INDEX IF NOT EXISTS idx_resource_alert_time ON resource_alert (alert_time);
CREATE INDEX IF NOT EXISTS idx_resource_alert_type ON resource_alert (resource_type);
CREATE INDEX IF NOT EXISTS idx_platform_health_date ON platform_health (statistic_date);
CREATE INDEX IF NOT EXISTS idx_platform_health_project ON platform_health (project_id);
CREATE INDEX IF NOT EXISTS idx_cloud_cost_account ON cloud_cost (account_id);
CREATE INDEX IF NOT EXISTS idx_cloud_cost_billing_period ON cloud_cost (cost_date);
CREATE INDEX IF NOT EXISTS idx_cloud_cost_date ON cloud_cost (cost_date);
CREATE INDEX IF NOT EXISTS idx_cloud_cost_linked_account ON cloud_cost (linked_account_id);
CREATE INDEX IF NOT EXISTS idx_cloud_cost_product_code ON cloud_cost (product_code);
CREATE INDEX IF NOT EXISTS idx_cloud_cost_project ON cloud_cost (project_id);
CREATE INDEX IF NOT EXISTS idx_regulation_category ON regulation_update (category);
CREATE INDEX IF NOT EXISTS idx_regulation_date ON regulation_update (publish_date);
CREATE INDEX IF NOT EXISTS idx_cost_optimization_category ON cost_optimization (category);
CREATE INDEX IF NOT EXISTS idx_cost_optimization_product ON cost_optimization (product_code);
CREATE INDEX IF NOT EXISTS idx_cost_optimization_project ON cost_optimization (project_id);
CREATE INDEX IF NOT EXISTS idx_cost_optimization_status ON cost_optimization (status);
CREATE INDEX IF NOT EXISTS idx_industry_dynamic_category ON industry_dynamic (category);
CREATE INDEX IF NOT EXISTS idx_industry_dynamic_publish_date ON industry_dynamic (publish_date DESC);
CREATE INDEX IF NOT EXISTS idx_res_util_project ON resource_utilization (project_id);
CREATE INDEX IF NOT EXISTS idx_res_util_resource_id ON resource_utilization (resource_id);
CREATE INDEX IF NOT EXISTS idx_res_util_type ON resource_utilization (resource_type);
CREATE INDEX IF NOT EXISTS idx_res_util_vendor ON resource_utilization (vendor);
