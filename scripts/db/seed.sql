INSERT INTO app_role (id, role_key, role_name, description, built_in) VALUES
('90000000-0000-4000-8000-000000000001', 'viewer', '只读用户', '查看数据和报表，无修改权限', true),
('90000000-0000-4000-8000-000000000002', 'maintainer', '维护者', '维护项目、处理告警、导入账单、管理配置', true),
('90000000-0000-4000-8000-000000000003', 'admin', '管理员', '拥有全部权限，包含用户与角色管理', true)
ON CONFLICT (id) DO UPDATE SET
role_key = EXCLUDED.role_key,
role_name = EXCLUDED.role_name,
description = EXCLUDED.description,
built_in = EXCLUDED.built_in,
_updated_at = CURRENT_TIMESTAMP;

INSERT INTO app_user (id, username, password_hash, display_name, email, status, module_permissions) VALUES
('91000000-0000-4000-8000-000000000001', 'local-admin', 'scrypt$9_u0uLN-aEkdjAI2MAT73g$GmwFxd0AUjBqs0rE4ul11hTywcKD_O2UjBXW3ULTOypAWTyRYagypa6CXW6PZOBSJbBxfnRvDp3F0ZaoZC7U0w', '本地管理员', 'local-admin@example.com', 'active', '["dashboard","projects","assets","cloudCost","operation"]'::jsonb),
('91000000-0000-4000-8000-000000000002', 'ops-maintainer', 'scrypt$b44ICPzM4WOw4xr01dbNBg$GU3YGHlYk97N6V7R0zh2pII9B77K5m1r-DPZw5Yqp0FyOjuEJLuMvjfnTyMLHypLXOyTfmmtTfDUzvp_W37CsQ', '运维维护者', 'ops-maintainer@example.com', 'active', '["dashboard","operation"]'::jsonb),
('91000000-0000-4000-8000-000000000003', 'readonly-user', 'scrypt$9rWI0ENrhDGoioUbm06PIA$Dd_Ms-dF7P84THYOYOw9CtQYcApFTRWU-3pbihL8GXzRjcg1BuJ4IwMasWcxNjPPLkbnBH_rjuMItRS252giKw', '只读用户', 'readonly-user@example.com', 'active', '["dashboard","projects","assets","cloudCost","operation"]'::jsonb),
('91000000-0000-4000-8000-000000000004', 'fin-user', 'scrypt$defaultUserSeed2026$v7krgkunBLnaDS3VNXPEmzu-17oPHu2ogMPvf6G1QhyP4XtTlZ5K104GcruRVPjNJ2f0uSq8-2P-FWADi5HT2g', '财务负责人', 'fin-user@example.com', 'active', '["dashboard","projects","cloudCost"]'::jsonb),
('91000000-0000-4000-8000-000000000005', 'asset-owner', 'scrypt$defaultUserSeed2026$v7krgkunBLnaDS3VNXPEmzu-17oPHu2ogMPvf6G1QhyP4XtTlZ5K104GcruRVPjNJ2f0uSq8-2P-FWADi5HT2g', '资产负责人', 'asset-owner@example.com', 'active', '["dashboard","assets","cloudCost"]'::jsonb),
('91000000-0000-4000-8000-000000000006', 'ops-viewer', 'scrypt$defaultUserSeed2026$v7krgkunBLnaDS3VNXPEmzu-17oPHu2ogMPvf6G1QhyP4XtTlZ5K104GcruRVPjNJ2f0uSq8-2P-FWADi5HT2g', '运维观察员', 'ops-viewer@example.com', 'active', '["dashboard","operation"]'::jsonb),
('91000000-0000-4000-8000-000000000007', 'asset-viewer', 'scrypt$defaultUserSeed2026$v7krgkunBLnaDS3VNXPEmzu-17oPHu2ogMPvf6G1QhyP4XtTlZ5K104GcruRVPjNJ2f0uSq8-2P-FWADi5HT2g', '资产观察员', 'asset-viewer@example.com', 'active', '["dashboard","assets","cloudCost"]'::jsonb)
ON CONFLICT (id) DO UPDATE SET
username = EXCLUDED.username,
password_hash = EXCLUDED.password_hash,
display_name = EXCLUDED.display_name,
email = EXCLUDED.email,
status = EXCLUDED.status,
module_permissions = EXCLUDED.module_permissions,
_updated_at = CURRENT_TIMESTAMP;

DELETE FROM app_user_role
WHERE user_id IN (
  '91000000-0000-4000-8000-000000000001'::uuid,
  '91000000-0000-4000-8000-000000000002'::uuid,
  '91000000-0000-4000-8000-000000000003'::uuid,
  '91000000-0000-4000-8000-000000000004'::uuid,
  '91000000-0000-4000-8000-000000000005'::uuid,
  '91000000-0000-4000-8000-000000000006'::uuid,
  '91000000-0000-4000-8000-000000000007'::uuid
);

INSERT INTO app_user_role (user_id, role_id, scope_type, scope_id)
SELECT assignment.user_id, role.id, assignment.scope_type, assignment.scope_id
FROM (
  VALUES
  ('91000000-0000-4000-8000-000000000001'::uuid, 'admin', 'global', NULL::uuid),
  ('91000000-0000-4000-8000-000000000001'::uuid, 'maintainer', 'global', NULL::uuid),
  ('91000000-0000-4000-8000-000000000001'::uuid, 'viewer', 'global', NULL::uuid),
  ('91000000-0000-4000-8000-000000000002'::uuid, 'maintainer', 'project', '11111111-1111-4111-8111-111111111111'::uuid),
  ('91000000-0000-4000-8000-000000000002'::uuid, 'maintainer', 'project', '44444444-4444-4444-8444-444444444444'::uuid),
  ('91000000-0000-4000-8000-000000000002'::uuid, 'viewer', 'project', '66666666-6666-4666-8666-666666666666'::uuid),
  ('91000000-0000-4000-8000-000000000003'::uuid, 'viewer', 'project', '11111111-1111-4111-8111-111111111111'::uuid),
  ('91000000-0000-4000-8000-000000000003'::uuid, 'viewer', 'project', '22222222-2222-4222-8222-222222222222'::uuid),
  ('91000000-0000-4000-8000-000000000003'::uuid, 'viewer', 'project', '33333333-3333-4333-8333-333333333333'::uuid),
  ('91000000-0000-4000-8000-000000000004'::uuid, 'maintainer', 'project', '22222222-2222-4222-8222-222222222222'::uuid),
  ('91000000-0000-4000-8000-000000000004'::uuid, 'maintainer', 'project', '55555555-5555-4555-8555-555555555555'::uuid),
  ('91000000-0000-4000-8000-000000000005'::uuid, 'maintainer', 'project', '33333333-3333-4333-8333-333333333333'::uuid),
  ('91000000-0000-4000-8000-000000000005'::uuid, 'maintainer', 'project', '66666666-6666-4666-8666-666666666666'::uuid),
  ('91000000-0000-4000-8000-000000000006'::uuid, 'viewer', 'project', '11111111-1111-4111-8111-111111111111'::uuid),
  ('91000000-0000-4000-8000-000000000006'::uuid, 'viewer', 'project', '44444444-4444-4444-8444-444444444444'::uuid),
  ('91000000-0000-4000-8000-000000000007'::uuid, 'viewer', 'project', '33333333-3333-4333-8333-333333333333'::uuid),
  ('91000000-0000-4000-8000-000000000007'::uuid, 'viewer', 'project', '22222222-2222-4222-8222-222222222222'::uuid)
) AS assignment(user_id, role_key, scope_type, scope_id)
JOIN app_role role ON role.role_key = assignment.role_key
ON CONFLICT DO NOTHING;

INSERT INTO project (id, project_code, project_name, status, start_date, end_date, owner, members, remark, _created_at, _updated_at) VALUES
('11111111-1111-4111-8111-111111111111', 'BMW-AD-001', '宝马自动驾驶合规平台', 'active', '2026-01-15 00:00:00+08', '2026-12-31 00:00:00+08', ROW('local-admin')::user_profile, '[{"userId":"local-admin","role":"maintainer"},{"userId":"ops-maintainer","role":"maintainer"},{"userId":"ops-viewer","role":"viewer"},{"userId":"readonly-user","role":"viewer"}]'::jsonb, 'L3 自动驾驶数据、工单 SLA 与运营合规统一管理', '2026-01-15 09:00:00+08', CURRENT_TIMESTAMP),
('22222222-2222-4222-8222-222222222222', 'QCOM-AD-002', '高通自动驾驶合规云成本平台', 'active', '2026-02-01 00:00:00+08', '2026-10-31 00:00:00+08', ROW('local-admin')::user_profile, '[{"userId":"local-admin","role":"maintainer"},{"userId":"fin-user","role":"maintainer"},{"userId":"readonly-user","role":"viewer"},{"userId":"asset-viewer","role":"viewer"}]'::jsonb, '智驾芯片仿真云资源账单、归因与优化闭环', '2026-02-01 09:00:00+08', CURRENT_TIMESTAMP),
('33333333-3333-4333-8333-333333333333', 'MB-CV-003', '奔驰车联网资产合规台账', 'planning', '2026-05-01 00:00:00+08', '2026-11-30 00:00:00+08', ROW('local-admin')::user_profile, '[{"userId":"local-admin","role":"maintainer"},{"userId":"asset-owner","role":"maintainer"},{"userId":"asset-viewer","role":"viewer"},{"userId":"readonly-user","role":"viewer"}]'::jsonb, '车联网云资源、边缘节点与 CMDB 主数据同步', '2026-05-01 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET
project_code = EXCLUDED.project_code,
project_name = EXCLUDED.project_name,
status = EXCLUDED.status,
start_date = EXCLUDED.start_date,
end_date = EXCLUDED.end_date,
owner = EXCLUDED.owner,
members = EXCLUDED.members,
remark = EXCLUDED.remark,
_updated_at = CURRENT_TIMESTAMP;

INSERT INTO project (id, project_code, project_name, status, start_date, end_date, owner, members, remark, _created_at, _updated_at) VALUES
('44444444-4444-4444-8444-444444444444', 'NIO-DATA-004', '蔚来车端数据出境评估项目', 'active', '2026-03-01 00:00:00+08', '2026-09-30 00:00:00+08', ROW('ops-maintainer')::user_profile, '[{"userId":"ops-maintainer","role":"maintainer"},{"userId":"ops-viewer","role":"viewer"},{"userId":"readonly-user","role":"viewer"}]'::jsonb, '围绕车端日志、道路采集数据出境评估材料和审批链路补齐整改', '2026-03-01 09:00:00+08', CURRENT_TIMESTAMP),
('55555555-5555-4555-8555-555555555555', 'BOSCH-FIN-005', '博世智能座舱财务合规项目', 'active', '2026-04-01 00:00:00+08', '2026-12-15 00:00:00+08', ROW('fin-user')::user_profile, '[{"userId":"fin-user","role":"maintainer"},{"userId":"local-admin","role":"maintainer"}]'::jsonb, '智能座舱交付合同、回款节点、付款偏离和人力成本燃尽跟踪', '2026-04-01 09:00:00+08', CURRENT_TIMESTAMP),
('66666666-6666-4666-8666-666666666666', 'MBLY-ARCH-006', 'Mobileye 自动驾驶资源优化治理', 'suspended', '2026-02-15 00:00:00+08', '2026-08-31 00:00:00+08', ROW('asset-owner')::user_profile, '[{"userId":"asset-owner","role":"maintainer"},{"userId":"ops-viewer","role":"viewer"}]'::jsonb, '自动驾驶仿真与感知训练低利用率资源治理', '2026-02-15 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET
project_code = EXCLUDED.project_code,
project_name = EXCLUDED.project_name,
status = EXCLUDED.status,
start_date = EXCLUDED.start_date,
end_date = EXCLUDED.end_date,
owner = EXCLUDED.owner,
members = EXCLUDED.members,
remark = EXCLUDED.remark,
_updated_at = CURRENT_TIMESTAMP;

INSERT INTO project_finance (id, project_id, finance_type, supplier_name, config, planned_progress, actual_progress, deviation_rate, month, planned_hours, actual_hours, _created_at, _updated_at) VALUES
('fa111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'receipt', NULL, '{"cycleDays":90,"batches":[{"node":"首付款","ratio":30},{"node":"验收款","ratio":50},{"node":"质保金","ratio":20}]}'::jsonb, '{"nodes":[{"date":"2026-04-30","amount":120000},{"date":"2026-06-30","amount":180000},{"date":"2026-10-30","amount":72000}]}'::jsonb, '{"nodes":[{"date":"2026-05-12","amount":100000,"status":"delayed","delayedDate":"2026-05-12"},{"date":"2026-06-30","amount":0,"status":"pending"}]}'::jsonb, 18, '2026-05', 0, 0, '2026-05-01 10:00:00+08', CURRENT_TIMESTAMP),
('fa222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'payment', '云服务供应商', '{"cycleDays":30,"batches":[{"node":"月度结算","ratio":100}]}'::jsonb, '{"nodes":[{"date":"2026-05-20","amount":80000},{"date":"2026-06-20","amount":85000}]}'::jsonb, '{"nodes":[{"date":"2026-05-20","amount":80000,"status":"completed"},{"date":"2026-06-20","amount":0,"status":"pending"}]}'::jsonb, 0, '2026-05', 0, 0, '2026-05-01 10:00:00+08', CURRENT_TIMESTAMP),
('fa333333-3333-4333-8333-333333333333', '22222222-2222-4222-8222-222222222222', 'manhour', NULL, NULL, NULL, NULL, 12, '2026-03', 1100, 980, '2026-03-31 18:00:00+08', CURRENT_TIMESTAMP),
('fa444444-4444-4444-8444-444444444444', '22222222-2222-4222-8222-222222222222', 'manhour', NULL, NULL, NULL, NULL, 21, '2026-04', 1200, 1420, '2026-04-30 18:00:00+08', CURRENT_TIMESTAMP),
('fa555555-5555-4555-8555-555555555555', '22222222-2222-4222-8222-222222222222', 'manhour', NULL, NULL, NULL, NULL, 8, '2026-05', 1250, 1160, '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO project_finance (id, project_id, finance_type, supplier_name, config, planned_progress, actual_progress, deviation_rate, month, planned_hours, actual_hours, _created_at, _updated_at) VALUES
('fa666666-6666-4666-8666-666666666666', '44444444-4444-4444-8444-444444444444', 'receipt', NULL, '{"cycleDays":60,"batches":[{"node":"整改启动","ratio":40},{"node":"材料验收","ratio":60}]}'::jsonb, '{"nodes":[{"date":"2026-05-15","amount":90000},{"date":"2026-08-30","amount":135000}]}'::jsonb, '{"nodes":[{"date":"2026-05-22","amount":70000,"status":"delayed","delayedDate":"2026-05-22"},{"date":"2026-08-30","amount":0,"status":"pending"}]}'::jsonb, 0.28, '2026-05', 0, 0, '2026-05-20 10:00:00+08', CURRENT_TIMESTAMP),
('fa777777-7777-4777-8777-777777777777', '44444444-4444-4444-8444-444444444444', 'manhour', NULL, NULL, NULL, NULL, 0.16, '2026-05', 900, 1040, '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP),
('fa888888-8888-4888-8888-888888888888', '55555555-5555-4555-8555-555555555555', 'receipt', NULL, '{"cycleDays":45,"batches":[{"node":"首付款","ratio":35},{"node":"上线款","ratio":45},{"node":"尾款","ratio":20}]}'::jsonb, '{"nodes":[{"date":"2026-05-30","amount":160000},{"date":"2026-07-15","amount":205000},{"date":"2026-11-30","amount":92000}]}'::jsonb, '{"nodes":[{"date":"2026-05-30","amount":160000,"status":"completed"},{"date":"2026-07-15","amount":0,"status":"pending"},{"date":"2026-11-30","amount":0,"status":"pending"}]}'::jsonb, 0.05, '2026-05', 0, 0, '2026-05-30 18:00:00+08', CURRENT_TIMESTAMP),
('fa999999-9999-4999-8999-999999999999', '55555555-5555-4555-8555-555555555555', 'payment', '实施供应商 A', '{"cycleDays":30,"batches":[{"node":"月度付款","ratio":100}]}'::jsonb, '{"nodes":[{"date":"2026-05-25","amount":60000},{"date":"2026-06-25","amount":72000}]}'::jsonb, '{"nodes":[{"date":"2026-05-25","amount":60000,"status":"completed"},{"date":"2026-06-25","amount":0,"status":"pending"}]}'::jsonb, 0.02, '2026-05', 0, 0, '2026-05-25 18:00:00+08', CURRENT_TIMESTAMP),
('fabbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '66666666-6666-4666-8666-666666666666', 'manhour', NULL, NULL, NULL, NULL, 0.31, '2026-05', 700, 920, '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO project_finance (id, project_id, finance_type, supplier_name, config, planned_progress, actual_progress, deviation_rate, month, planned_hours, actual_hours, _created_at, _updated_at) VALUES
('facccccc-cccc-4ccc-8ccc-ccccccccccc1', '22222222-2222-4222-8222-222222222222', 'receipt', NULL, '{"cycleDays":60,"batches":[{"node":"PoC验收","ratio":40},{"node":"平台上线","ratio":60}]}'::jsonb, '{"nodes":[{"date":"2026-06-15","amount":180000},{"date":"2026-09-30","amount":270000}]}'::jsonb, '{"nodes":[{"date":"2026-06-15","amount":0,"status":"pending"},{"date":"2026-09-30","amount":0,"status":"pending"}]}'::jsonb, 0.11, '2026-06', 0, 0, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('facccccc-cccc-4ccc-8ccc-ccccccccccc2', '22222222-2222-4222-8222-222222222222', 'payment', '芯片仿真云服务商', '{"cycleDays":30,"batches":[{"node":"月度结算","ratio":100}]}'::jsonb, '{"nodes":[{"date":"2026-06-20","amount":98000},{"date":"2026-07-20","amount":102000}]}'::jsonb, '{"nodes":[{"date":"2026-06-20","amount":0,"status":"pending"},{"date":"2026-07-20","amount":0,"status":"pending"}]}'::jsonb, 0.08, '2026-06', 0, 0, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('facccccc-cccc-4ccc-8ccc-ccccccccccc3', '33333333-3333-4333-8333-333333333333', 'receipt', NULL, '{"cycleDays":45,"batches":[{"node":"CMDB接入","ratio":50},{"node":"台账验收","ratio":50}]}'::jsonb, '{"nodes":[{"date":"2026-06-18","amount":110000},{"date":"2026-10-15","amount":110000}]}'::jsonb, '{"nodes":[{"date":"2026-06-18","amount":0,"status":"pending"},{"date":"2026-10-15","amount":0,"status":"pending"}]}'::jsonb, 0.07, '2026-06', 0, 0, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('facccccc-cccc-4ccc-8ccc-ccccccccccc4', '33333333-3333-4333-8333-333333333333', 'payment', 'CMDB实施供应商', '{"cycleDays":30,"batches":[{"node":"实施付款","ratio":100}]}'::jsonb, '{"nodes":[{"date":"2026-06-25","amount":68000},{"date":"2026-08-25","amount":72000}]}'::jsonb, '{"nodes":[{"date":"2026-06-25","amount":0,"status":"pending"},{"date":"2026-08-25","amount":0,"status":"pending"}]}'::jsonb, 0.04, '2026-06', 0, 0, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('facccccc-cccc-4ccc-8ccc-ccccccccccc5', '33333333-3333-4333-8333-333333333333', 'manhour', NULL, NULL, NULL, NULL, 0.12, '2026-06', 760, 850, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('facccccc-cccc-4ccc-8ccc-ccccccccccc6', '44444444-4444-4444-8444-444444444444', 'payment', '数据合规咨询供应商', '{"cycleDays":30,"batches":[{"node":"整改咨询费","ratio":100}]}'::jsonb, '{"nodes":[{"date":"2026-06-22","amount":52000},{"date":"2026-08-22","amount":58000}]}'::jsonb, '{"nodes":[{"date":"2026-06-22","amount":0,"status":"pending"},{"date":"2026-08-22","amount":0,"status":"pending"}]}'::jsonb, 0.09, '2026-06', 0, 0, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('facccccc-cccc-4ccc-8ccc-ccccccccccc7', '55555555-5555-4555-8555-555555555555', 'manhour', NULL, NULL, NULL, NULL, 0.18, '2026-06', 820, 970, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('facccccc-cccc-4ccc-8ccc-ccccccccccc8', '66666666-6666-4666-8666-666666666666', 'receipt', NULL, '{"cycleDays":45,"batches":[{"node":"资源治理报告","ratio":100}]}'::jsonb, '{"nodes":[{"date":"2026-06-12","amount":95000}]}'::jsonb, '{"nodes":[{"date":"2026-06-12","amount":0,"status":"pending"}]}'::jsonb, 0.22, '2026-06', 0, 0, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('facccccc-cccc-4ccc-8ccc-ccccccccccc9', '66666666-6666-4666-8666-666666666666', 'payment', '架构优化咨询商', '{"cycleDays":30,"batches":[{"node":"咨询尾款","ratio":100}]}'::jsonb, '{"nodes":[{"date":"2026-06-10","amount":36000}]}'::jsonb, '{"nodes":[{"date":"2026-06-10","amount":0,"status":"pending"}]}'::jsonb, 0.26, '2026-06', 0, 0, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO hardware_asset (id, asset_code, asset_name, type, purchase_date, maintenance_expire_date, status, owner, project_id, _created_at, _updated_at) VALUES
('aaaaaaaa-0001-4000-8000-000000000001', 'HW-DB-001', '合规数据库服务器', 'server', '2024-09-01 00:00:00+08', '2026-06-18 00:00:00+08', 'in_use', ROW('local-admin')::user_profile, '11111111-1111-4111-8111-111111111111', '2024-09-01 10:00:00+08', CURRENT_TIMESTAMP),
('aaaaaaaa-0002-4000-8000-000000000002', 'HW-NET-002', '核心交换机', 'network', '2024-12-20 00:00:00+08', '2026-09-30 00:00:00+08', 'in_use', ROW('local-admin')::user_profile, '33333333-3333-4333-8333-333333333333', '2024-12-20 10:00:00+08', CURRENT_TIMESTAMP),
('aaaaaaaa-0003-4000-8000-000000000003', 'HW-GPU-003', '算法验证服务器', 'server', '2025-06-01 00:00:00+08', '2026-06-12 00:00:00+08', 'maintenance', ROW('asset-owner')::user_profile, '33333333-3333-4333-8333-333333333333', '2025-06-01 10:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO hardware_asset (id, asset_code, asset_name, type, purchase_date, maintenance_expire_date, status, owner, project_id, _created_at, _updated_at) VALUES
('aaaaaaaa-0004-4000-8000-000000000004', 'HW-LOG-004', '日志归档服务器', 'server', '2025-02-12 00:00:00+08', '2026-07-08 00:00:00+08', 'in_use', ROW('ops-maintainer')::user_profile, '44444444-4444-4444-8444-444444444444', '2025-02-12 10:00:00+08', CURRENT_TIMESTAMP),
('aaaaaaaa-0005-4000-8000-000000000005', 'HW-FW-005', '数据出口防火墙', 'network', '2024-11-06 00:00:00+08', '2026-06-05 00:00:00+08', 'maintenance', ROW('asset-owner')::user_profile, '44444444-4444-4444-8444-444444444444', '2024-11-06 10:00:00+08', CURRENT_TIMESTAMP),
('aaaaaaaa-0006-4000-8000-000000000006', 'HW-BK-006', '财务备份一体机', 'storage', '2025-04-15 00:00:00+08', '2027-04-15 00:00:00+08', 'in_use', ROW('fin-user')::user_profile, '55555555-5555-4555-8555-555555555555', '2025-04-15 10:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cloud_asset (id, resource_id, resource_name, type, vendor, account_id, belong_company, cost_center, owner, status, project_id, _created_at, _updated_at) VALUES
('bbbbbbbb-0001-4000-8000-000000000001', 'i-ops-001', '运维 API 集群', 'ecs', 'AWS', '10001', '四维图新', 'OPS', ROW('local-admin')::user_profile, 'running', '11111111-1111-4111-8111-111111111111', '2026-03-10 10:00:00+08', CURRENT_TIMESTAMP),
('bbbbbbbb-0002-4000-8000-000000000002', 'rds-cost-002', '成本分析数据库', 'rds', 'AWS', '10002', '四维图新', 'FIN', ROW('fin-user')::user_profile, 'running', '22222222-2222-4222-8222-222222222222', '2026-03-20 10:00:00+08', CURRENT_TIMESTAMP),
('bbbbbbbb-0003-4000-8000-000000000003', 'tos-bill-003', '账单对象存储桶', 'object_storage', 'Volcengine', '20001', '四维图新', 'FIN', ROW('fin-user')::user_profile, 'running', '22222222-2222-4222-8222-222222222222', '2026-04-08 10:00:00+08', CURRENT_TIMESTAMP),
('bbbbbbbb-0004-4000-8000-000000000004', 'eks-cmdb-004', 'CMDB 同步任务集群', 'kubernetes', 'AWS', '10003', '四维图新', 'ASSET', ROW('asset-owner')::user_profile, 'running', '33333333-3333-4333-8333-333333333333', '2026-05-02 10:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cloud_asset (id, resource_id, resource_name, type, vendor, account_id, belong_company, cost_center, owner, status, project_id, _created_at, _updated_at) VALUES
('bbbbbbbb-0005-4000-8000-000000000005', 'rds-data-005', '数据出境审计库', 'rds', 'AWS', '10004', '四维图新', 'DATA', ROW('ops-maintainer')::user_profile, 'running', '44444444-4444-4444-8444-444444444444', '2026-05-10 10:00:00+08', CURRENT_TIMESTAMP),
('bbbbbbbb-0006-4000-8000-000000000006', 'oss-fin-006', '财务凭证归档桶', 'object_storage', 'Volcengine', '20002', '四维图新', 'FIN', ROW('fin-user')::user_profile, 'running', '55555555-5555-4555-8555-555555555555', '2026-05-12 10:00:00+08', CURRENT_TIMESTAMP),
('bbbbbbbb-0007-4000-8000-000000000007', 'i-idle-007', '暂停优化计算节点', 'ecs', 'AWS', '10005', '四维图新', 'ARCH', ROW('asset-owner')::user_profile, 'stopped', '66666666-6666-4666-8666-666666666666', '2026-02-20 10:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cloud_cost (id, account_id, resource_type, cost_date, amount, belong_company, cost_center, owner, is_anomaly, anomaly_rate, suggest, project_id, invoice_id, payer_account_id, linked_account_id, linked_account_name, record_type, product_code, product_name, usage_type, item_description, usage_quantity, cost_before_tax, credits, tax_amount, tax_type, total_cost, currency_code, anomaly_status, _created_at, _updated_at) VALUES
('cccccccc-0001-4000-8000-000000000001', '10001', 'ecs', '2026-03', 11600, '四维图新', 'OPS', 'local-admin', false, 0, NULL, '11111111-1111-4111-8111-111111111111', 'INV-202603-001', 'payer-1', '10001', '生产账号', 'LinkedLineItem', 'AmazonEC2', 'Elastic Compute Cloud', 'BoxUsage', 'API 集群计算费用', 310, 11600, 0, 0, 'none', 11600, 'CNY', 'none', '2026-03-31 18:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0002-4000-8000-000000000002', '10001', 'ecs', '2026-04', 12600, '四维图新', 'OPS', 'local-admin', false, 0, NULL, '11111111-1111-4111-8111-111111111111', 'INV-202604-001', 'payer-1', '10001', '生产账号', 'LinkedLineItem', 'AmazonEC2', 'Elastic Compute Cloud', 'BoxUsage', 'API 集群计算费用', 320, 12600, 0, 0, 'none', 12600, 'CNY', 'none', '2026-04-30 18:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0003-4000-8000-000000000003', '10002', 'rds', '2026-04', 21800, '四维图新', 'FIN', 'fin-user', true, 38, '数据库规格偏高，建议降配并设置冷备窗口', '22222222-2222-4222-8222-222222222222', 'INV-202604-002', 'payer-1', '10002', '成本账号', 'LinkedLineItem', 'AmazonRDS', 'Relational Database Service', 'InstanceUsage', '成本库规格偏高', 720, 21800, 0, 0, 'none', 21800, 'CNY', 'pending', '2026-04-30 18:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0004-4000-8000-000000000004', '20001', 'object_storage', '2026-05', 5200, '四维图新', 'FIN', 'fin-user', false, 0, NULL, '22222222-2222-4222-8222-222222222222', 'INV-202605-003', 'payer-2', '20001', '火山账单账号', 'LinkedLineItem', 'VolcengineTOS', '对象存储 TOS', 'StorageUsage', '账单归档存储费用', 910, 5200, 0, 0, 'none', 5200, 'CNY', 'none', '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0005-4000-8000-000000000005', '10003', 'kubernetes', '2026-05', 15800, '四维图新', 'ASSET', 'asset-owner', true, 24, '夜间利用率偏低，建议调整节点池弹性策略', '33333333-3333-4333-8333-333333333333', 'INV-202605-004', 'payer-1', '10003', '资产账号', 'LinkedLineItem', 'AmazonEKS', 'Elastic Kubernetes Service', 'ClusterUsage', 'CMDB 同步集群费用', 520, 15800, 0, 0, 'none', 15800, 'CNY', 'pending', '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cloud_cost (id, account_id, resource_type, cost_date, amount, belong_company, cost_center, owner, is_anomaly, anomaly_rate, suggest, project_id, invoice_id, payer_account_id, linked_account_id, linked_account_name, record_type, product_code, product_name, usage_type, item_description, usage_quantity, cost_before_tax, credits, tax_amount, tax_type, total_cost, currency_code, anomaly_status, _created_at, _updated_at) VALUES
('cccccccc-0006-4000-8000-000000000006', '10004', 'rds', '2026-05', 17600, '四维图新', 'DATA', 'ops-maintainer', true, 31, '审计库读写峰值集中，建议启用冷热分层并压缩归档周期', '44444444-4444-4444-8444-444444444444', 'INV-202605-005', 'payer-1', '10004', '数据账号', 'LinkedLineItem', 'AmazonRDS', 'Relational Database Service', 'InstanceUsage', '审计库实例费用', 620, 17600, 0, 0, 'none', 17600, 'CNY', 'pending', '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0007-4000-8000-000000000007', '10004', 's3', '2026-05', 8600, '四维图新', 'DATA', 'ops-maintainer', false, 0, NULL, '44444444-4444-4444-8444-444444444444', 'INV-202605-006', 'payer-1', '10004', '数据账号', 'LinkedLineItem', 'AmazonS3', 'Simple Storage Service', 'StorageUsage', '日志归档存储费用', 2200, 8600, 0, 0, 'none', 8600, 'CNY', 'none', '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0008-4000-8000-000000000008', '20002', 'object_storage', '2026-05', 6800, '四维图新', 'FIN', 'fin-user', false, 0, NULL, '55555555-5555-4555-8555-555555555555', 'INV-202605-007', 'payer-2', '20002', '财务归档账号', 'LinkedLineItem', 'VolcengineTOS', '对象存储 TOS', 'StorageUsage', '财务凭证归档费用', 1100, 6800, 0, 0, 'none', 6800, 'CNY', 'none', '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0009-4000-8000-000000000009', '10005', 'ecs', '2026-05', 13200, '四维图新', 'ARCH', 'asset-owner', true, 42, '暂停项目仍保留按量实例，建议停机释放或转为快照保留', '66666666-6666-4666-8666-666666666666', 'INV-202605-008', 'payer-1', '10005', '架构优化账号', 'LinkedLineItem', 'AmazonEC2', 'Elastic Compute Cloud', 'BoxUsage', '闲置计算节点费用', 410, 13200, 0, 0, 'none', 13200, 'CNY', 'pending', '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0010-4000-8000-000000000010', '10005', 'nat_gateway', '2026-05', 4200, '四维图新', 'ARCH', 'asset-owner', false, 0, NULL, '66666666-6666-4666-8666-666666666666', 'INV-202605-009', 'payer-1', '10005', '架构优化账号', 'LinkedLineItem', 'AmazonVPC', 'Virtual Private Cloud', 'NatGateway-Hours', 'NAT 网关保留费用', 720, 4200, 0, 0, 'none', 4200, 'CNY', 'none', '2026-05-28 18:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cloud_cost (id, account_id, resource_type, cost_date, amount, belong_company, cost_center, owner, is_anomaly, anomaly_rate, suggest, project_id, invoice_id, payer_account_id, linked_account_id, linked_account_name, record_type, product_code, product_name, usage_type, item_description, usage_quantity, cost_before_tax, credits, tax_amount, tax_type, total_cost, currency_code, anomaly_status, _created_at, _updated_at) VALUES
('cccccccc-0011-4000-8000-000000000011', '10001', 'ecs', '2026-06', 13280, '四维图新', 'OPS', 'local-admin', false, 0, NULL, '11111111-1111-4111-8111-111111111111', 'INV-202606-001', 'payer-1', '10001', '生产账号', 'LinkedLineItem', 'AmazonEC2', 'Elastic Compute Cloud', 'BoxUsage', '6月 API 集群计算费用', 336, 13280, 0, 0, 'none', 13280, 'CNY', 'none', '2026-06-01 10:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0012-4000-8000-000000000012', '10002', 'rds', '2026-06', 22600, '四维图新', 'FIN', 'fin-user', true, 27, '6月成本库连接数偏高，建议评估读写分离', '22222222-2222-4222-8222-222222222222', 'INV-202606-002', 'payer-1', '10002', '成本账号', 'LinkedLineItem', 'AmazonRDS', 'Relational Database Service', 'InstanceUsage', '6月成本库实例费用', 744, 22600, 0, 0, 'none', 22600, 'CNY', 'pending', '2026-06-01 10:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0013-4000-8000-000000000013', '10004', 'rds', '2026-06', 18150, '四维图新', 'DATA', 'ops-maintainer', false, 0, NULL, '44444444-4444-4444-8444-444444444444', 'INV-202606-003', 'payer-1', '10004', '数据账号', 'LinkedLineItem', 'AmazonRDS', 'Relational Database Service', 'InstanceUsage', '6月审计库实例费用', 640, 18150, 0, 0, 'none', 18150, 'CNY', 'none', '2026-06-01 10:00:00+08', CURRENT_TIMESTAMP),
('cccccccc-0014-4000-8000-000000000014', '20002', 'object_storage', '2026-06', 7100, '四维图新', 'FIN', 'fin-user', false, 0, NULL, '55555555-5555-4555-8555-555555555555', 'INV-202606-004', 'payer-2', '20002', '财务归档账号', 'LinkedLineItem', 'VolcengineTOS', '对象存储 TOS', 'StorageUsage', '6月财务凭证归档费用', 1180, 7100, 0, 0, 'none', 7100, 'CNY', 'none', '2026-06-01 10:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cost_optimization (id, product_code, product_name, category, current_spec, recommended_spec, monthly_cost_before, monthly_cost_after, monthly_savings, suggestion, status, project_id, _created_at, _updated_at) VALUES
('dddddddd-0001-4000-8000-000000000001', 'AmazonRDS', 'RDS 数据库', 'oversized', 'db.r6g.4xlarge', 'db.r6g.2xlarge', 21800, 13200, 8600, 'CPU 与内存利用率连续 30 天低于 35%，建议降配并保留快照回滚。', 'pending', '22222222-2222-4222-8222-222222222222', '2026-05-27 09:00:00+08', CURRENT_TIMESTAMP),
('dddddddd-0002-4000-8000-000000000002', 'AmazonEC2', 'ECS 计算实例', 'reserved_candidate', '按量付费', '一年期节省计划', 12600, 9600, 3000, '稳定运行负载适合购买 Savings Plan。', 'adopted', '11111111-1111-4111-8111-111111111111', '2026-05-26 09:00:00+08', CURRENT_TIMESTAMP),
('dddddddd-0003-4000-8000-000000000003', 'AmazonEKS', 'Kubernetes 集群', 'idle_resource', '固定 6 节点', '业务低谷降至 3 节点', 15800, 11200, 4600, '结合夜间流量设置节点池弹性伸缩策略。', 'pending', '33333333-3333-4333-8333-333333333333', '2026-05-28 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cost_optimization (id, product_code, product_name, category, current_spec, recommended_spec, monthly_cost_before, monthly_cost_after, monthly_savings, suggestion, status, project_id, _created_at, _updated_at) VALUES
('dddddddd-0004-4000-8000-000000000004', 'AmazonRDS', 'RDS 数据库', 'modernizable', '单实例审计库', '读写分离 + 冷归档', 17600, 12100, 5500, '审计日志访问呈周期性，建议热数据保留 30 天，其余转冷归档。', 'pending', '44444444-4444-4444-8444-444444444444', '2026-05-28 09:00:00+08', CURRENT_TIMESTAMP),
('dddddddd-0005-4000-8000-000000000005', 'VolcengineTOS', '对象存储 TOS', 'idle_resource', '标准存储', '低频访问存储', 6800, 3900, 2900, '财务凭证读取频率低，建议配置生命周期转低频。', 'pending', '55555555-5555-4555-8555-555555555555', '2026-05-28 09:00:00+08', CURRENT_TIMESTAMP),
('dddddddd-0006-4000-8000-000000000006', 'AmazonEC2', 'ECS 计算实例', 'idle_resource', 'm6i.2xlarge 按量', '释放实例并保留镜像', 13200, 1200, 12000, '项目暂停期间仍产生计算费用，建议释放实例。', 'pending', '66666666-6666-4666-8666-666666666666', '2026-05-28 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO resource_utilization (id, resource_id, resource_name, resource_type, vendor, instance_type, region, cpu_avg_7d, cpu_avg_30d, cpu_max_7d, memory_avg_7d, memory_avg_30d, network_in_7d, network_out_7d, ri_coverage, sp_coverage, status, project_id, data_source, _created_at, _updated_at) VALUES
('eeeeeeee-0001-4000-8000-000000000001', 'i-ops-001', '运维 API 集群', 'ecs', 'AWS', 'm6i.xlarge', 'cn-north-1', 46, 42, 81, 58, 54, 380, 420, 'reserved', 'covered', 'running', '11111111-1111-4111-8111-111111111111', 'cloud_api', '2026-05-28 08:00:00+08', CURRENT_TIMESTAMP),
('eeeeeeee-0002-4000-8000-000000000002', 'rds-cost-002', '成本分析数据库', 'rds', 'AWS', 'db.r6g.4xlarge', 'cn-north-1', 21, 29, 44, 34, 32, 120, 110, 'on_demand', 'none', 'running', '22222222-2222-4222-8222-222222222222', 'cloud_api', '2026-05-28 08:00:00+08', CURRENT_TIMESTAMP),
('eeeeeeee-0003-4000-8000-000000000003', 'eks-cmdb-004', 'CMDB 同步任务集群', 'kubernetes', 'AWS', 'm6i.large', 'cn-north-1', 18, 24, 61, 37, 41, 260, 230, 'on_demand', 'none', 'running', '33333333-3333-4333-8333-333333333333', 'cloud_api', '2026-05-28 08:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO resource_utilization (id, resource_id, resource_name, resource_type, vendor, instance_type, region, cpu_avg_7d, cpu_avg_30d, cpu_max_7d, memory_avg_7d, memory_avg_30d, network_in_7d, network_out_7d, ri_coverage, sp_coverage, status, project_id, data_source, _created_at, _updated_at) VALUES
('eeeeeeee-0004-4000-8000-000000000004', 'rds-data-005', '数据出境审计库', 'rds', 'AWS', 'db.r6g.2xlarge', 'cn-north-1', 32, 28, 76, 44, 39, 180, 160, 'on_demand', 'none', 'running', '44444444-4444-4444-8444-444444444444', 'cloud_api', '2026-05-28 08:00:00+08', CURRENT_TIMESTAMP),
('eeeeeeee-0005-4000-8000-000000000005', 'oss-fin-006', '财务凭证归档桶', 'object_storage', 'Volcengine', 'standard', 'cn-beijing', 0, 0, 0, 0, 0, 35, 18, 'none', 'none', 'running', '55555555-5555-4555-8555-555555555555', 'cloud_api', '2026-05-28 08:00:00+08', CURRENT_TIMESTAMP),
('eeeeeeee-0006-4000-8000-000000000006', 'i-idle-007', '暂停优化计算节点', 'ecs', 'AWS', 'm6i.2xlarge', 'cn-north-1', 4, 6, 18, 12, 15, 24, 31, 'on_demand', 'none', 'stopped', '66666666-6666-4666-8666-666666666666', 'cloud_api', '2026-05-28 08:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_health (id, resource_type, score, sla_availability, sla_reach_rate, mttr, statistic_date, ticket_type, project_id, response_time, _created_at, _updated_at) VALUES
('ffffffff-0001-4000-8000-000000000001', 'api', 92, 99.95, 96, 28, '2026-05-26', '故障', '11111111-1111-4111-8111-111111111111', 180, '2026-05-26 23:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0002-4000-8000-000000000002', 'database', 86, 99.80, 91, 45, '2026-05-27', '变更', '22222222-2222-4222-8222-222222222222', 240, '2026-05-27 23:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0003-4000-8000-000000000003', 'asset_sync', 89, 99.88, 94, 35, '2026-05-28', '同步', '33333333-3333-4333-8333-333333333333', 210, '2026-05-28 23:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_health (id, resource_type, score, sla_availability, sla_reach_rate, mttr, statistic_date, ticket_type, project_id, response_time, _created_at, _updated_at) VALUES
('ffffffff-0004-4000-8000-000000000004', 'audit', 78, 99.30, 83, 66, '2026-05-28', '整改', '44444444-4444-4444-8444-444444444444', 360, '2026-05-28 23:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0005-4000-8000-000000000005', 'finance', 91, 99.92, 95, 31, '2026-05-28', '财务', '55555555-5555-4555-8555-555555555555', 190, '2026-05-28 23:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0006-4000-8000-000000000006', 'compute', 64, 98.70, 76, 88, '2026-05-28', '资源', '66666666-6666-4666-8666-666666666666', 520, '2026-05-28 23:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_health (id, resource_type, score, sla_availability, sla_reach_rate, mttr, statistic_date, ticket_type, project_id, response_time, _created_at, _updated_at) VALUES
('ffffffff-0101-4000-8000-000000000101', 'api', 94, 99.96, 97, 24, '2026-06-01', 'incident', '11111111-1111-4111-8111-111111111111', 145, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0102-4000-8000-000000000102', 'release', 91, 99.92, 95, 34, '2026-06-01', 'change', '11111111-1111-4111-8111-111111111111', 170, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0103-4000-8000-000000000103', 'service_desk', 89, 99.90, 93, 42, '2026-06-01', 'service_request', '11111111-1111-4111-8111-111111111111', 190, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0104-4000-8000-000000000104', 'cost_api', 88, 99.84, 92, 41, '2026-06-01', 'incident', '22222222-2222-4222-8222-222222222222', 220, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0105-4000-8000-000000000105', 'cost_change', 90, 99.88, 94, 36, '2026-06-01', 'change', '22222222-2222-4222-8222-222222222222', 205, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0106-4000-8000-000000000106', 'cost_service', 87, 99.80, 91, 48, '2026-06-01', 'service_request', '22222222-2222-4222-8222-222222222222', 240, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0107-4000-8000-000000000107', 'cmdb_api', 90, 99.91, 94, 33, '2026-06-01', 'incident', '33333333-3333-4333-8333-333333333333', 185, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0108-4000-8000-000000000108', 'cmdb_change', 86, 99.78, 90, 55, '2026-06-01', 'change', '33333333-3333-4333-8333-333333333333', 250, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0109-4000-8000-000000000109', 'cmdb_service', 88, 99.82, 92, 44, '2026-06-01', 'service_request', '33333333-3333-4333-8333-333333333333', 230, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0110-4000-8000-000000000110', 'audit_api', 82, 99.55, 86, 68, '2026-06-01', 'incident', '44444444-4444-4444-8444-444444444444', 380, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0111-4000-8000-000000000111', 'audit_change', 85, 99.70, 89, 59, '2026-06-01', 'change', '44444444-4444-4444-8444-444444444444', 320, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP),
('ffffffff-0112-4000-8000-000000000112', 'audit_service', 87, 99.76, 91, 50, '2026-06-01', 'service_request', '44444444-4444-4444-8444-444444444444', 280, '2026-06-01 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO compliance_alert (id, alert_type, alert_time, level, content, status, project_id, _created_at, _updated_at) VALUES
('12121212-0001-4000-8000-000000000001', 'data_security', '2026-05-23 09:30:00+08', 'high', '数据出境评估材料待补充', 'pending', '11111111-1111-4111-8111-111111111111', '2026-05-23 09:30:00+08', CURRENT_TIMESTAMP),
('12121212-0002-4000-8000-000000000002', 'geo_compliance', '2026-05-20 10:20:00+08', 'medium', '测绘资质附件即将到期', 'processed', '33333333-3333-4333-8333-333333333333', '2026-05-20 10:20:00+08', CURRENT_TIMESTAMP),
('12121212-0003-4000-8000-000000000003', 'privacy_review', '2026-05-28 15:00:00+08', 'medium', '隐私影响评估记录缺少责任人确认', 'pending', '22222222-2222-4222-8222-222222222222', '2026-05-28 15:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO compliance_alert (id, alert_type, alert_time, level, content, status, project_id, _created_at, _updated_at) VALUES
('12121212-0004-4000-8000-000000000004', 'data_export', '2026-05-27 10:30:00+08', 'high', '数据出境评估审批记录缺少业务确认附件', 'pending', '44444444-4444-4444-8444-444444444444', '2026-05-27 10:30:00+08', CURRENT_TIMESTAMP),
('12121212-0005-4000-8000-000000000005', 'finance_control', '2026-05-26 14:10:00+08', 'low', '付款审批节点与合同条款不一致，需复核', 'processed', '55555555-5555-4555-8555-555555555555', '2026-05-26 14:10:00+08', CURRENT_TIMESTAMP),
('12121212-0006-4000-8000-000000000006', 'cost_governance', '2026-05-28 17:40:00+08', 'medium', '暂停项目仍有活跃云资源，需补充保留依据', 'pending', '66666666-6666-4666-8666-666666666666', '2026-05-28 17:40:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO compliance_alert (id, alert_type, alert_time, level, content, status, project_id, _created_at, _updated_at) VALUES
('12121212-0101-4000-8000-000000000101', 'data_security', '2026-06-01 09:20:00+08', 'high', '6月数据安全审计发现敏感字段脱敏策略未覆盖新接口', 'pending', '11111111-1111-4111-8111-111111111111', '2026-06-01 09:20:00+08', CURRENT_TIMESTAMP),
('12121212-0102-4000-8000-000000000102', 'privacy_review', '2026-06-01 10:10:00+08', 'medium', '6月隐私影响评估记录待补齐处理目的说明', 'pending', '22222222-2222-4222-8222-222222222222', '2026-06-01 10:10:00+08', CURRENT_TIMESTAMP),
('12121212-0103-4000-8000-000000000103', 'cmdb_integrity', '2026-06-01 11:30:00+08', 'low', 'CMDB 资产项目归属字段缺失比例超过阈值', 'processed', '33333333-3333-4333-8333-333333333333', '2026-06-01 11:30:00+08', CURRENT_TIMESTAMP),
('12121212-0104-4000-8000-000000000104', 'data_export', '2026-06-01 14:15:00+08', 'high', '数据出境传输记录缺少审批单号回填', 'pending', '44444444-4444-4444-8444-444444444444', '2026-06-01 14:15:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO resource_alert (id, resource_name, resource_type, alert_level, alert_content, status, alert_time, resolved_time, project_id, _created_at, _updated_at) VALUES
('13131313-0001-4000-8000-000000000001', '运维 API 集群', 'ecs', 'critical', 'CPU 连续 10 分钟超过 90%', 'firing', '2026-05-28 13:00:00+08', NULL, '11111111-1111-4111-8111-111111111111', '2026-05-28 13:00:00+08', CURRENT_TIMESTAMP),
('13131313-0002-4000-8000-000000000002', '成本分析数据库', 'rds', 'warning', '连接数接近上限', 'resolved', '2026-05-26 11:00:00+08', '2026-05-27 08:00:00+08', '22222222-2222-4222-8222-222222222222', '2026-05-26 11:00:00+08', CURRENT_TIMESTAMP),
('13131313-0003-4000-8000-000000000003', 'CMDB 同步任务集群', 'kubernetes', 'info', '同步延迟超过 15 分钟', 'firing', '2026-05-28 20:00:00+08', NULL, '33333333-3333-4333-8333-333333333333', '2026-05-28 20:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO resource_alert (id, resource_name, resource_type, alert_level, alert_content, status, alert_time, resolved_time, project_id, _created_at, _updated_at) VALUES
('13131313-0004-4000-8000-000000000004', '数据出境审计库', 'rds', 'warning', '慢查询数量 1 小时内增长 45%', 'firing', '2026-05-28 16:00:00+08', NULL, '44444444-4444-4444-8444-444444444444', '2026-05-28 16:00:00+08', CURRENT_TIMESTAMP),
('13131313-0005-4000-8000-000000000005', '财务凭证归档桶', 'object_storage', 'info', '生命周期策略未启用', 'firing', '2026-05-28 18:20:00+08', NULL, '55555555-5555-4555-8555-555555555555', '2026-05-28 18:20:00+08', CURRENT_TIMESTAMP),
('13131313-0006-4000-8000-000000000006', '暂停优化计算节点', 'ecs', 'critical', '暂停项目资源仍处于计费状态', 'firing', '2026-05-28 19:30:00+08', NULL, '66666666-6666-4666-8666-666666666666', '2026-05-28 19:30:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO resource_alert (id, resource_name, resource_type, alert_level, alert_content, status, alert_time, resolved_time, project_id, _created_at, _updated_at) VALUES
('13131313-0101-4000-8000-000000000101', '运维 API 集群', 'ecs', 'warning', '6月接口 P95 响应时间超过 800ms', 'firing', '2026-06-01 09:45:00+08', NULL, '11111111-1111-4111-8111-111111111111', '2026-06-01 09:45:00+08', CURRENT_TIMESTAMP),
('13131313-0102-4000-8000-000000000102', '成本分析数据库', 'rds', 'critical', '6月数据库 CPU 连续 15 分钟超过 90%', 'firing', '2026-06-01 10:25:00+08', NULL, '22222222-2222-4222-8222-222222222222', '2026-06-01 10:25:00+08', CURRENT_TIMESTAMP),
('13131313-0103-4000-8000-000000000103', 'CMDB 同步任务集群', 'kubernetes', 'info', '6月同步队列积压超过 500 条', 'resolved', '2026-06-01 11:15:00+08', '2026-06-01 11:40:00+08', '33333333-3333-4333-8333-333333333333', '2026-06-01 11:15:00+08', CURRENT_TIMESTAMP),
('13131313-0104-4000-8000-000000000104', '数据出境审计库', 'rds', 'warning', '6月慢查询数量 1 小时内增长 38%', 'firing', '2026-06-01 14:30:00+08', NULL, '44444444-4444-4444-8444-444444444444', '2026-06-01 14:30:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO contract_certificate (id, type, name, expire_date, remind_days, receiver_users, status, remark, project_id, _created_at, _updated_at) VALUES
('14141414-0001-4000-8000-000000000001', 'contract', '云服务采购合同', '2026-07-03 00:00:00+08', 30, '["local-admin","fin-user"]'::jsonb, 'valid', '年度续约待确认', '22222222-2222-4222-8222-222222222222', '2025-07-03 09:00:00+08', CURRENT_TIMESTAMP),
('14141414-0002-4000-8000-000000000002', 'compliance_cert', '测绘资质证书', '2026-06-16 00:00:00+08', 30, '["local-admin","asset-viewer"]'::jsonb, 'renewing', '正在准备续期材料', '33333333-3333-4333-8333-333333333333', '2025-01-10 09:00:00+08', CURRENT_TIMESTAMP),
('14141414-0003-4000-8000-000000000003', 'security_cert', '等保测评报告', '2026-08-20 00:00:00+08', 45, '["local-admin"]'::jsonb, 'valid', '待跟进年度复测计划', '11111111-1111-4111-8111-111111111111', '2025-08-20 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO contract_certificate (id, type, name, expire_date, remind_days, receiver_users, status, remark, project_id, _created_at, _updated_at) VALUES
('14141414-0004-4000-8000-000000000004', 'license', '数据出境安全评估批复', '2026-06-30 00:00:00+08', 20, '["ops-maintainer","local-admin"]'::jsonb, 'valid', '需在整改完成后补充归档', '44444444-4444-4444-8444-444444444444', '2025-12-20 09:00:00+08', CURRENT_TIMESTAMP),
('14141414-0005-4000-8000-000000000005', 'contract', '财务实施服务合同', '2026-07-20 00:00:00+08', 30, '["fin-user","local-admin"]'::jsonb, 'valid', '二阶段付款节点待确认', '55555555-5555-4555-8555-555555555555', '2026-01-20 09:00:00+08', CURRENT_TIMESTAMP),
('14141414-0006-4000-8000-000000000006', 'contract', '架构优化咨询合同', '2026-06-10 00:00:00+08', 15, '["asset-owner"]'::jsonb, 'terminated', '项目暂停后合同终止待归档', '66666666-6666-4666-8666-666666666666', '2026-02-20 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO regulation_update (id, title, category, summary, source_url, publish_date, status, _created_at, _updated_at) VALUES
('15151515-0001-4000-8000-000000000001', '汽车数据安全管理若干规定（试行）', 'data_security', '明确汽车数据处理者在重要数据、个人信息、车外数据等场景下的数据安全管理要求。', 'https://www.gov.cn/zhengce/zhengceku/2021-09/12/content_5640023.htm', '2026-05-22', 'published', '2026-05-22 09:00:00+08', CURRENT_TIMESTAMP),
('15151515-0002-4000-8000-000000000002', '促进和规范数据跨境流动规定', 'data_security', '明确数据出境安全评估、个人信息出境标准合同、个人信息保护认证等跨境流动规则。', 'https://www.cac.gov.cn/2024-03/22/c_1712776611775634.htm', '2026-05-16', 'published', '2026-05-16 09:00:00+08', CURRENT_TIMESTAMP),
('15151515-0003-4000-8000-000000000003', '智能网联汽车准入和上路通行试点通知', 'autonomous_driving', '明确智能网联汽车准入、上路通行试点、运行安全和责任边界等管理要求。', 'https://www.gov.cn/zhengce/zhengceku/202311/content_6915788.htm', '2026-05-12', 'published', '2026-05-12 09:00:00+08', CURRENT_TIMESTAMP),
('15151515-0004-4000-8000-000000000004', '自然资源部关于加强智能网联汽车有关测绘地理信息安全管理的通知', 'geo_compliance', '明确智能网联汽车测绘地理信息数据采集、存储、传输、处理和对外提供的安全管理边界。', 'https://www.gov.cn/zhengce/zhengceku/202407/content_6965227.htm', '2026-05-10', 'published', '2026-05-10 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET
title = EXCLUDED.title,
category = EXCLUDED.category,
summary = EXCLUDED.summary,
source_url = EXCLUDED.source_url,
publish_date = EXCLUDED.publish_date,
status = EXCLUDED.status,
_updated_at = CURRENT_TIMESTAMP;

INSERT INTO industry_dynamic (id, title, category, dynamic_type, summary, source_url, publish_date, status, _created_at, _updated_at) VALUES
('16161616-0001-4000-8000-000000000001', '智能网联汽车准入和上路通行试点进入合规落地阶段', 'connected_vehicle', 'regulatory_update', '准入试点要求企业把车辆运行安全、数据安全、网络安全和事故处置能力纳入闭环管理。', 'https://www.gov.cn/zhengce/zhengceku/202311/content_6915788.htm', '2026-05-25', 'published', '2026-05-25 09:00:00+08', CURRENT_TIMESTAMP),
('16161616-0002-4000-8000-000000000002', '智能网联汽车测绘地理信息安全管理要求强化', 'geo_info', 'warning_case', '车端道路采集、地图要素提取、云端加工和对外提供需要形成资质、审批、留痕和访问控制闭环。', 'https://www.gov.cn/zhengce/zhengceku/202407/content_6965227.htm', '2026-05-21', 'published', '2026-05-21 09:00:00+08', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET
title = EXCLUDED.title,
category = EXCLUDED.category,
dynamic_type = EXCLUDED.dynamic_type,
summary = EXCLUDED.summary,
source_url = EXCLUDED.source_url,
publish_date = EXCLUDED.publish_date,
status = EXCLUDED.status,
_updated_at = CURRENT_TIMESTAMP;

INSERT INTO cost_config_rule (id, rule_type, dimension, source_key, target_value, description, _created_at, _updated_at) VALUES
('17171717-0001-4000-8000-000000000001', 'cmdb_connection', 'cloud_asset', 'cmdb-prod', '{"name":"CMDB 生产环境","baseUrl":"https://cmdb.example.com/api","authType":"bearer_token","authCredential":"[REDACTED]","requestTimeout":10000,"pageSize":200,"enabled":true}', 'CMDB 主数据连接', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0002-4000-8000-000000000002', 'cmdb_field_mapping', 'cloud_asset', 'cloud-resource-id', '{"assetType":"cloud","localField":"resourceId","cmdbField":"resource_id"}', '云资产字段映射：资源ID', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0003-4000-8000-000000000003', 'cmdb_field_mapping', 'cloud_asset', 'cloud-resource-name', '{"assetType":"cloud","localField":"resourceName","cmdbField":"name"}', '云资产字段映射：资源名称', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0018-4000-8000-000000000018', 'cmdb_field_mapping', 'cloud_asset', 'cloud-project-id', '{"assetType":"cloud","localField":"projectId","cmdbField":"project_code"}', '云资产字段映射：项目', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0019-4000-8000-000000000019', 'cmdb_field_mapping', 'cloud_asset', 'cloud-account-id', '{"assetType":"cloud","localField":"accountId","cmdbField":"cloud_account"}', '云资产字段映射：账号', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0020-4000-8000-000000000020', 'cmdb_field_mapping', 'hardware_asset', 'hardware-asset-code', '{"assetType":"hardware","localField":"assetCode","cmdbField":"asset_code"}', '硬件资产字段映射：资产编号', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0021-4000-8000-000000000021', 'cmdb_field_mapping', 'hardware_asset', 'hardware-asset-name', '{"assetType":"hardware","localField":"assetName","cmdbField":"asset_name"}', '硬件资产字段映射：资产名称', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0022-4000-8000-000000000022', 'cmdb_field_mapping', 'hardware_asset', 'hardware-expire-date', '{"assetType":"hardware","localField":"maintenanceExpireDate","cmdbField":"maintenance_expire_date"}', '硬件资产字段映射：维保到期日', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0004-4000-8000-000000000004', 'cmdb_sync_config', 'cloud_asset', 'daily-cloud-sync', '{"name":"每日云资产同步","connectionName":"cmdb-prod","assetType":"cloud","apiPath":"/assets/cloud","incrementalField":"updated_at","filterParams":"{}","projectMatchField":"project_code","projectMappings":[{"cmdbValue":"BMW-AD-001","projectId":"11111111-1111-4111-8111-111111111111"},{"cmdbValue":"QCOM-AD-002","projectId":"22222222-2222-4222-8222-222222222222"}],"conflictStrategy":"latest_wins","syncCron":"0 2 * * *","enabled":true}', 'CMDB 云资产同步策略', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0005-4000-8000-000000000005', 'health_connection', 'platform_health', 'itsm-health', '{"name":"ITSM 工单系统","baseUrl":"https://itsm.example.com/api","authType":"api_key","authCredential":"[REDACTED]","requestTimeout":10000,"pageSize":100,"enabled":true}', '健康度数据源连接配置', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0006-4000-8000-000000000006', 'health_field_mapping', 'platform_health', 'health-sla-availability', '{"localField":"slaAvailability","remoteField":"sla_availability"}', '健康度字段映射：可用性', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0023-4000-8000-000000000023', 'health_field_mapping', 'platform_health', 'health-sla-reach-rate', '{"localField":"slaReachRate","remoteField":"sla_reach_rate"}', '健康度字段映射：SLA达成率', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0024-4000-8000-000000000024', 'health_field_mapping', 'platform_health', 'health-mttr', '{"localField":"mttr","remoteField":"mttr"}', '健康度字段映射：MTTR', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0025-4000-8000-000000000025', 'health_field_mapping', 'platform_health', 'health-response-time', '{"localField":"responseTime","remoteField":"response_time"}', '健康度字段映射：响应时间', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0007-4000-8000-000000000007', 'health_sync_config', 'platform_health', 'health-daily-sync', '{"name":"健康度每日同步","connectionName":"itsm-health","apiPath":"/sla/metrics","incrementalField":"statisticDate","filterParams":"{}","projectMatchField":"projectCode","projectMappings":[],"conflictStrategy":"latest_wins","syncCron":"0 1 * * *","enabled":true}', '健康度同步策略', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0008-4000-8000-000000000008', 'compliance_connection', 'compliance_alert', 'compliance-alert-api', '{"name":"合规告警系统","baseUrl":"https://compliance.example.com/api","authType":"bearer_token","authCredential":"[REDACTED]","requestTimeout":10000,"pageSize":100,"enabled":true}', '合规告警数据源连接配置', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0009-4000-8000-000000000009', 'compliance_field_mapping', 'compliance_alert', 'compliance-alert-type', '{"localField":"alertType","remoteField":"type"}', '合规告警字段映射：类型', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0026-4000-8000-000000000026', 'compliance_field_mapping', 'compliance_alert', 'compliance-level', '{"localField":"level","remoteField":"severity"}', '合规告警字段映射：等级', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0027-4000-8000-000000000027', 'compliance_field_mapping', 'compliance_alert', 'compliance-content', '{"localField":"content","remoteField":"message"}', '合规告警字段映射：内容', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0028-4000-8000-000000000028', 'compliance_field_mapping', 'compliance_alert', 'compliance-status', '{"localField":"status","remoteField":"state"}', '合规告警字段映射：状态', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0010-4000-8000-000000000010', 'compliance_sync_config', 'compliance_alert', 'compliance-daily-sync', '{"name":"合规告警每日同步","connectionName":"compliance-alert-api","apiPath":"/alerts","incrementalField":"alertTime","filterParams":"{}","projectMatchField":"projectCode","projectMappings":[],"conflictStrategy":"latest_wins","syncCron":"0 3 * * *","enabled":true}', '合规告警同步策略', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0011-4000-8000-000000000011', 'alert_connection', 'resource_alert', 'prometheus-alert', '{"name":"Prometheus Alertmanager","baseUrl":"https://alert.example.com/api","authType":"api_key","authCredential":"[REDACTED]","requestTimeout":8000,"pageSize":100,"enabled":true}', '资源告警数据源连接配置', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0012-4000-8000-000000000012', 'alert_field_mapping', 'resource_alert', 'alert-resource-name', '{"localField":"resourceName","remoteField":"labels.instance"}', '资源告警字段映射：资源名称', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0029-4000-8000-000000000029', 'alert_field_mapping', 'resource_alert', 'alert-resource-type', '{"localField":"resourceType","remoteField":"labels.resource_type"}', '资源告警字段映射：资源类型', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0030-4000-8000-000000000030', 'alert_field_mapping', 'resource_alert', 'alert-level', '{"localField":"alertLevel","remoteField":"labels.severity"}', '资源告警字段映射：告警级别', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0031-4000-8000-000000000031', 'alert_field_mapping', 'resource_alert', 'alert-content', '{"localField":"alertContent","remoteField":"annotations.description"}', '资源告警字段映射：告警内容', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0013-4000-8000-000000000013', 'alert_sync_config', 'resource_alert', 'alert-realtime-sync', '{"name":"资源告警同步","connectionName":"prometheus-alert","apiPath":"/api/v2/alerts","incrementalField":"startsAt","filterParams":"{}","projectMatchField":"labels.project_code","projectMappings":[],"conflictStrategy":"latest_wins","syncCron":"*/10 * * * *","enabled":true}', '资源告警同步策略', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0014-4000-8000-000000000014', 'storage_sync', 'cost_center', 'aws-bill-s3', '{"name":"AWS 账单 S3","projectId":"22222222-2222-4222-8222-222222222222","provider":"aws_s3","bucketName":"demo-cur-bucket","region":"cn-north-1","accessKeyId":"[REDACTED]","secretAccessKey":"[REDACTED]","roleArn":"","endpoint":"","filePathPrefix":"cur/","schedule":"0 9 * * *","enabled":true}', '{"provider":"aws_s3"}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0015-4000-8000-000000000015', 'storage_sync', 'cost_center', 'volcengine-bill-tos', '{"name":"火山引擎账单 TOS","projectId":"22222222-2222-4222-8222-222222222222","provider":"volcengine_tos","bucketName":"demo-tos-bill","region":"cn-beijing","accessKeyId":"[REDACTED]","secretAccessKey":"[REDACTED]","endpoint":"tos-cn-beijing.volces.com","filePathPrefix":"bill/","schedule":"0 9 * * *","enabled":true}', '{"provider":"volcengine_tos"}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0016-4000-8000-000000000016', 'optimization_cloud_api', 'cloud_asset', 'aws-optimization-api', '{"name":"AWS 成本优化 API","provider":"aws","accessKeyId":"[REDACTED]","secretAccessKey":"[REDACTED]","region":"cn-north-1","roleArn":"","enabled":true}', '优化数据源：云 API', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('17171717-0017-4000-8000-000000000017', 'optimization_cmdb_link', 'cloud_asset', 'cmdb-cost-link', '{"name":"CMDB 成本中心关联","cmdbConnection":"cmdb-prod","resourceIdField":"resource_id","costCenterField":"cost_center","ownerField":"owner","enabled":true}', '优化数据源：CMDB 关联', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET
rule_type = EXCLUDED.rule_type,
dimension = EXCLUDED.dimension,
source_key = EXCLUDED.source_key,
target_value = EXCLUDED.target_value,
description = EXCLUDED.description,
_updated_at = CURRENT_TIMESTAMP;
