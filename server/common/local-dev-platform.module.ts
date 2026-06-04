import { Global, Module } from '@nestjs/common';
import { randomUUID } from 'crypto';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import {
  CapabilityService,
  DRIZZLE_DATABASE,
  FileService,
} from '@lark-apaas/fullstack-nestjs-core';
import * as schema from '@server/database/schema';

const now = new Date();
const day = (offset: number) => new Date(now.getTime() + offset * 86400000);

const VALEO_VV_PROJECT_IDS = new Set(['55555555-5555-4555-8555-555555555555']);

const mockProjects = [
  { id: '11111111-1111-4111-8111-111111111111', code: 'BMW-AD-001', name: '宝马自动驾驶合规平台', owner: 'local-admin', company: '宝马中国', costCenter: 'AD-COMPLIANCE', accountId: '11001', accountName: 'BMW 智驾生产账号', baseCost: 12800 },
  { id: '22222222-2222-4222-8222-222222222222', code: 'QCOM-AD-002', name: '高通自动驾驶合规云成本平台', owner: 'local-admin', company: 'Qualcomm', costCenter: 'AD-CLOUD', accountId: '12002', accountName: 'QCOM 仿真成本账号', baseCost: 22600 },
  { id: '33333333-3333-4333-8333-333333333333', code: 'MB-CV-003', name: '奔驰车联网资产合规台账', owner: 'asset-owner', company: 'Mercedes-Benz', costCenter: 'CV-ASSET', accountId: '13003', accountName: 'MB 资产同步账号', baseCost: 15800 },
  { id: '44444444-4444-4444-8444-444444444444', code: 'NIO-DATA-004', name: '蔚来车端数据出境评估项目', owner: 'ops-maintainer', company: 'NIO', costCenter: 'DATA-EGRESS', accountId: '14004', accountName: 'NIO 出境审计账号', baseCost: 18150 },
  { id: '55555555-5555-4555-8555-555555555555', code: 'VALEO-VV-REAL', name: 'Valeo/VV 线下合规', owner: 'fin-user', company: 'Valeo', costCenter: 'VV-OFFLINE', accountId: '20001', accountName: 'Valeo 真实账单账号', baseCost: 7100 },
  { id: '66666666-6666-4666-8666-666666666666', code: 'MBLY-ARCH-006', name: 'Mobileye 自动驾驶资源优化治理', owner: 'asset-owner', company: 'Mobileye', costCenter: 'AD-ARCH', accountId: '16006', accountName: 'Mobileye 架构治理账号', baseCost: 13200 },
];

const generatedMockProjects = mockProjects.filter((item) => !VALEO_VV_PROJECT_IDS.has(item.id));
const trendMonths = Array.from({ length: 12 }, (_, index) => {
  const date = new Date(now.getFullYear(), now.getMonth() - (11 - index), 1);
  return {
    index,
    date,
    label: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
  };
});

function stableWave(projectIndex: number, monthIndex: number, seed = 0) {
  return ((projectIndex + 2) * 17 + (monthIndex + 3) * 11 + seed * 7) % 19;
}

function makeGeneratedProjectFinanceRows(): Array<Record<string, any>> {
  return generatedMockProjects.flatMap((project, projectIndex) => trendMonths.flatMap((month): Array<Record<string, any>> => {
    const receiptAmount = 95000 + projectIndex * 24000 + month.index * 3600;
    const paymentAmount = 52000 + projectIndex * 18000 + month.index * 2600;
    const receiptDelayed = month.index % 5 === projectIndex % 5;
    const paymentDelayed = month.index % 6 === (projectIndex + 2) % 6;
    const receiptDate = `${month.label}-10`;
    const paymentDate = `${month.label}-20`;
    return [
      {
        id: `mock-fin-${project.code}-${month.label}-receipt`,
        projectId: project.id,
        financeType: 'receipt',
        supplierName: '',
        month: month.label,
        plannedProgress: { nodes: [{ date: receiptDate, amount: receiptAmount }] },
        actualProgress: { nodes: [{ date: receiptDate, amount: Math.round(receiptAmount * (receiptDelayed ? 0.78 : 1)), status: receiptDelayed ? 'delayed' : 'completed', delayedDate: receiptDelayed ? `${month.label}-18` : undefined }] },
        deviationRate: receiptDelayed ? 0.22 + projectIndex * 0.02 : 0.03,
        plannedHours: 0,
        actualHours: 0,
        createdAt: month.date,
        updatedAt: now,
      },
      {
        id: `mock-fin-${project.code}-${month.label}-payment`,
        projectId: project.id,
        financeType: 'payment',
        supplierName: `${project.company} 合规交付供应商`,
        month: month.label,
        plannedProgress: { nodes: [{ date: paymentDate, amount: paymentAmount }] },
        actualProgress: { nodes: [{ date: paymentDate, amount: Math.round(paymentAmount * (paymentDelayed ? 0.68 : 1)), status: paymentDelayed ? 'delayed' : 'completed', delayedDate: paymentDelayed ? `${month.label}-28` : undefined }] },
        deviationRate: paymentDelayed ? 0.25 : 0.04,
        plannedHours: 0,
        actualHours: 0,
        createdAt: month.date,
        updatedAt: now,
      },
      {
        id: `mock-fin-${project.code}-${month.label}-manhour`,
        projectId: project.id,
        financeType: 'manhour',
        supplierName: '',
        month: month.label,
        plannedProgress: null,
        actualProgress: null,
        deviationRate: 0.08 + stableWave(projectIndex, month.index, 1) / 200,
        plannedHours: 760 + projectIndex * 110,
        actualHours: 560 + projectIndex * 80 + month.index * 18,
        createdAt: month.date,
        updatedAt: now,
      },
    ];
  }));
}

function makeGeneratedCloudCostRows(): Array<Record<string, any>> {
  const products = [
    { resourceType: 'ecs', productCode: 'AmazonEC2', productName: 'Elastic Compute Cloud', usageType: 'BoxUsage', ratio: 0.42 },
    { resourceType: 'rds', productCode: 'AmazonRDS', productName: 'Relational Database Service', usageType: 'InstanceUsage', ratio: 0.34 },
    { resourceType: 'object_storage', productCode: 'AmazonS3', productName: 'Simple Storage Service', usageType: 'StorageUsage', ratio: 0.24 },
  ];
  return generatedMockProjects.flatMap((project, projectIndex) => trendMonths.flatMap((month) => products.map((product, productIndex) => {
    const monthlyBase = project.baseCost * (0.86 + month.index * 0.025 + stableWave(projectIndex, month.index, productIndex) / 180);
    const amount = Math.round(monthlyBase * product.ratio);
    const anomaly = productIndex === projectIndex % products.length && month.index % 4 === 2;
    return {
      id: `mock-cost-${project.code}-${month.label}-${product.productCode}`,
      accountId: project.accountId,
      resourceType: product.resourceType,
      costDate: month.label,
      amount,
      belongCompany: project.company,
      costCenter: project.costCenter,
      owner: project.owner,
      isAnomaly: anomaly,
      anomalyRate: anomaly ? 0.28 + projectIndex * 0.03 : 0,
      suggest: anomaly ? `${product.productName} 当月用量偏离基线，建议核查规格、保留周期和批处理任务。` : '',
      invoiceId: `MOCK-${project.code}-${month.label}-${productIndex + 1}`,
      payerAccountId: `payer-${project.accountId}`,
      linkedAccountId: project.accountId,
      linkedAccountName: project.accountName,
      recordType: 'LinkedLineItem',
      productCode: product.productCode,
      productName: product.productName,
      usageType: product.usageType,
      itemDescription: `${project.name} ${product.productName} ${month.label} 月度费用`,
      usageQuantity: 240 + month.index * 18 + productIndex * 70,
      costBeforeTax: amount,
      credits: 0,
      taxAmount: Math.round(amount * 0.06),
      taxType: 'VAT',
      totalCost: Math.round(amount * 1.06),
      currencyCode: 'CNY',
      anomalyStatus: anomaly ? 'pending' : 'processed',
      projectId: project.id,
      createdAt: month.date,
      updatedAt: now,
    };
  })));
}

function makeGeneratedPlatformHealthRows(): Array<Record<string, any>> {
  const ticketTypes = [
    { ticketType: 'incident', resourceType: 'api', mttr: 42, responseTime: 190 },
    { ticketType: 'change', resourceType: 'release', mttr: 34, responseTime: 170 },
    { ticketType: 'service_request', resourceType: 'service_desk', mttr: 48, responseTime: 220 },
  ];
  return generatedMockProjects.flatMap((project, projectIndex) => trendMonths.flatMap((month) => ticketTypes.map((item, typeIndex) => {
    const score = 84 + ((month.index + typeIndex + projectIndex) % 9);
    return {
      id: `mock-health-${project.code}-${month.label}-${item.ticketType}`,
      score,
      slaAvailability: 99.72 + score / 1000,
      slaReachRate: 88 + ((month.index + projectIndex + typeIndex) % 10),
      mttr: item.mttr + stableWave(projectIndex, month.index, typeIndex) / 2,
      responseTime: item.responseTime + stableWave(projectIndex, month.index, typeIndex + 2) * 4,
      resourceType: item.resourceType,
      ticketType: item.ticketType,
      statisticDate: `${month.label}-15`,
      projectId: project.id,
      createdAt: month.date,
      updatedAt: now,
    };
  })));
}

function makeGeneratedComplianceAlertRows(): Array<Record<string, any>> {
  const alertTypes = [
    { alertType: 'network_boundary', level: 'high', content: '网络边界策略与项目白名单不一致' },
    { alertType: 'abnormal_access', level: 'medium', content: '检测到非工作时段异常访问合规数据目录' },
    { alertType: 'permission_change', level: 'medium', content: '项目权限变更缺少审批单据关联' },
  ];
  return generatedMockProjects.flatMap((project, projectIndex) => trendMonths.flatMap((month) => alertTypes.map((item, typeIndex) => ({
    id: `mock-comp-${project.code}-${month.label}-${item.alertType}`,
    alertType: item.alertType,
    alertTime: new Date(month.date.getFullYear(), month.date.getMonth(), 6 + typeIndex * 7),
    level: typeIndex === projectIndex % 3 && month.index % 4 === 1 ? 'high' : item.level,
    content: `${project.name}：${item.content}`,
    status: month.index % 3 === typeIndex ? 'pending' : 'processed',
    projectId: project.id,
    createdAt: month.date,
    updatedAt: now,
  }))));
}

function makeGeneratedResourceAlertRows(): Array<Record<string, any>> {
  const resources = [
    { resourceType: 'ecs', resourceName: '合规 API 集群', level: 'critical', content: 'CPU 连续超过 90%，影响接口响应' },
    { resourceType: 'rds', resourceName: '合规审计数据库', level: 'warning', content: '连接数接近上限，需评估连接池配置' },
    { resourceType: 'object_storage', resourceName: '证据材料对象存储', level: 'info', content: '低频访问对象数量异常增加' },
  ];
  return generatedMockProjects.flatMap((project, projectIndex) => trendMonths.flatMap((month) => resources.map((item, resourceIndex) => {
    const firing = (month.index + projectIndex + resourceIndex) % 4 !== 0;
    const alertDate = new Date(month.date.getFullYear(), month.date.getMonth(), 8 + resourceIndex * 6);
    return {
      id: `mock-ra-${project.code}-${month.label}-${item.resourceType}`,
      resourceName: `${project.name}${item.resourceName}`,
      resourceType: item.resourceType,
      alertLevel: item.level,
      alertContent: item.content,
      status: firing ? 'firing' : 'resolved',
      alertTime: alertDate,
      resolvedTime: firing ? null : new Date(alertDate.getTime() + 2 * 86400000),
      projectId: project.id,
      createdAt: alertDate,
      updatedAt: now,
    };
  })));
}

function makeGeneratedAssetRows(kind: 'hardware' | 'cloud'): Array<Record<string, any>> {
  const hardwareTypes = ['server', 'network', 'storage'];
  const cloudTypes = ['ecs', 'rds', 'object_storage', 'kubernetes'];
  return generatedMockProjects.flatMap((project, projectIndex) => trendMonths.flatMap((month) => {
    if (kind === 'hardware') {
      return hardwareTypes.map((type, typeIndex) => ({
        id: `mock-hw-${project.code}-${month.label}-${type}`,
        assetCode: `HW-${project.code}-${month.label}-${typeIndex + 1}`,
        assetName: `${project.name}${type === 'server' ? '应用服务器' : type === 'network' ? '边界网络设备' : '归档存储设备'}`,
        type,
        sourceSystem: 'Mock CMDB',
        externalId: `CMDB-${project.code}-${month.label}-${type}`,
        lifecycleStage: typeIndex === 2 && month.index % 4 === 0 ? 'retiring' : 'online',
        lastDiscoveredAt: day(-1),
        lastActiveAt: day(-(typeIndex + 1)),
        location: ['北京亦庄机房', '上海张江机房', '深圳前海机房'][typeIndex],
        manufacturer: ['Dell', 'Huawei', 'NetApp'][typeIndex],
        model: ['PowerEdge R750', 'CloudEngine S6730', 'AFF A250'][typeIndex],
        serialNumber: `SN-${project.code}-${month.label}-${typeIndex}`,
        businessSystem: project.name,
        department: ['合规交付中心', '基础设施部', '数据安全部'][typeIndex],
        maintainer: project.owner,
        supplierName: `${project.company} 硬件服务商`,
        supplierContact: `${project.code.toLowerCase()}-hw@demo.local`,
        contractName: `${project.name}硬件与维保合同`,
        contractNo: `${project.code}-HW-${month.label}`,
        contractExpireDate: day(30 + typeIndex * 40 + projectIndex * 7),
        certificateName: `${project.name}等保/安全证明`,
        certificateNo: `${project.code}-CERT-${month.label}`,
        certificateExpireDate: day(60 + typeIndex * 45),
        licenseName: `${project.name}商业软件授权`,
        licenseNo: `${project.code}-LIC-${month.label}`,
        licenseExpireDate: day(45 + typeIndex * 50),
        maintenanceVendor: `${project.company} 运维服务商`,
        maintenanceLevel: typeIndex === 0 ? '7x24' : '5x8',
        riskLevel: typeIndex === projectIndex % 3 ? 'high' : 'medium',
        riskReason: typeIndex === projectIndex % 3 ? '承载关键合规链路，需要优先补齐审计和变更记录。' : '纳入周期巡检和证照到期管理。',
        isSensitive: typeIndex !== 1,
        dataCategory: typeIndex === 0 ? '重要数据' : typeIndex === 1 ? '网络配置' : '归档数据',
        complianceTags: ['车联网', '数据安全', '资产治理'],
        purchaseDate: new Date(month.date.getFullYear(), month.date.getMonth(), 3),
        maintenanceExpireDate: day(25 + typeIndex * 35),
        status: typeIndex === 2 && month.index % 5 === 0 ? 'maintenance' : 'in_use',
        owner: project.owner,
        projectId: project.id,
        createdAt: month.date,
        updatedAt: now,
      })) as Array<Record<string, any>>;
    }

    return cloudTypes.map((type, typeIndex) => ({
      id: `mock-ca-${project.code}-${month.label}-${type}`,
      resourceId: `${project.code.toLowerCase()}-${type}-${month.label}`,
      resourceName: `${project.name}${type === 'ecs' ? '计算集群' : type === 'rds' ? '合规数据库' : type === 'object_storage' ? '证据对象存储' : '同步任务集群'}`,
      type,
      vendor: type === 'object_storage' && projectIndex % 2 === 0 ? 'Volcengine' : 'AWS',
      accountId: project.accountId,
      sourceSystem: 'Mock Cloud API',
      externalId: `arn:mock:${project.code}:${type}:${month.label}`,
      lifecycleStage: typeIndex === 3 && month.index % 4 === 0 ? 'changing' : 'online',
      lastDiscoveredAt: day(-1),
      lastActiveAt: day(-(typeIndex + 1)),
      region: typeIndex % 2 === 0 ? 'cn-north-1' : 'cn-shanghai',
      availabilityZone: typeIndex % 2 === 0 ? 'cn-north-1a' : 'cn-shanghai-a',
      vpcId: `vpc-${project.code.toLowerCase()}`,
      subnetId: `subnet-${typeIndex + 1}`,
      privateIp: `10.${projectIndex + 10}.${month.index + 1}.${typeIndex + 20}`,
      publicIp: typeIndex === 0 ? `52.82.${projectIndex}.${month.index + 20}` : '',
      instanceSpec: type === 'ecs' ? 'c6i.2xlarge' : type === 'rds' ? 'db.r6g.2xlarge' : type === 'object_storage' ? '标准存储 20TB' : 'm6i.large x 6',
      businessSystem: project.name,
      department: ['平台运维部', '财务分析部', '数据安全部', '资产管理部'][typeIndex],
      maintainer: project.owner,
      supplierName: typeIndex % 2 === 0 ? 'AWS 中国' : '火山引擎',
      supplierContact: `${project.code.toLowerCase()}-cloud@demo.local`,
      belongCompany: project.company,
      costCenter: project.costCenter,
      billingAccountId: `payer-${project.accountId}`,
      budgetCode: `${project.code}-BUDGET-2026`,
      contractName: `${project.name}云资源服务合同`,
      contractNo: `${project.code}-CLOUD-${month.label}`,
      contractExpireDate: day(35 + typeIndex * 30),
      certificateName: `${project.name}云服务安全责任说明`,
      certificateNo: `${project.code}-CLOUD-CERT-${month.label}`,
      certificateExpireDate: day(70 + typeIndex * 40),
      licenseName: `${project.name}云服务授权`,
      licenseNo: `${project.code}-CLOUD-LIC-${month.label}`,
      licenseExpireDate: day(55 + typeIndex * 35),
      maintenanceVendor: typeIndex % 2 === 0 ? 'AWS 企业支持' : '火山引擎企业支持',
      maintenanceLevel: 'Enterprise',
      maintenanceExpireDate: day(45 + typeIndex * 25),
      riskLevel: typeIndex === projectIndex % 4 ? 'high' : 'medium',
      riskReason: typeIndex === projectIndex % 4 ? '成本、权限或网络边界存在异常信号，需要联动核查。' : '运行稳定，纳入常规治理。',
      isSensitive: type !== 'ecs',
      dataCategory: type === 'rds' ? '合规审计数据' : type === 'object_storage' ? '证据材料' : '运行数据',
      dataPurpose: '车联网合规运营',
      isCrossBorder: project.id === '44444444-4444-4444-8444-444444444444',
      isExternallyShared: type === 'ecs',
      complianceTags: ['车联网', '数据安全', '云资源'],
      owner: project.owner,
      status: typeIndex === 3 && month.index % 6 === 0 ? 'maintenance' : 'running',
      projectId: project.id,
      createdAt: month.date,
      updatedAt: now,
    })) as Array<Record<string, any>>;
  }));
}

function makeGeneratedOptimizationRows(): Array<Record<string, any>> {
  const categories = [
    { category: 'idle_resource', productCode: 'AmazonEC2', productName: 'ECS 计算实例', before: 12800, rate: 0.32 },
    { category: 'oversized', productCode: 'AmazonRDS', productName: 'RDS 数据库', before: 21600, rate: 0.42 },
    { category: 'reserved_candidate', productCode: 'AmazonEKS', productName: 'EKS 任务集群', before: 15800, rate: 0.24 },
  ];
  return generatedMockProjects.flatMap((project, projectIndex) => categories.map((item, index) => {
    const before = item.before + projectIndex * 1800;
    const savings = Math.round(before * item.rate);
    return {
      id: `mock-opt-${project.code}-${item.category}`,
      productCode: item.productCode,
      productName: item.productName,
      category: item.category,
      currentSpec: index === 0 ? '按量付费低利用率实例' : index === 1 ? '规格高于近 30 天峰值需求' : '稳定运行负载',
      recommendedSpec: index === 0 ? '释放或迁移到函数计算' : index === 1 ? '降配一档并保留回滚窗口' : '一年期 Savings Plan / RI',
      monthlyCostBefore: before,
      monthlyCostAfter: before - savings,
      monthlySavings: savings,
      suggestion: `${project.name}${item.productName}存在${item.category === 'idle_resource' ? '低利用率' : item.category === 'oversized' ? '规格偏高' : '承诺折扣覆盖不足'}，预计每月可节约 ${savings} 元。`,
      status: index === 2 ? 'adopted' : 'pending',
      projectId: project.id,
      detectTime: day(-index - 1),
      createdAt: day(-index - 1),
      updatedAt: now,
    };
  }));
}

function makeGeneratedContractRows(): Array<Record<string, any>> {
  return generatedMockProjects.flatMap((project, index) => [
    { id: `mock-cert-${project.code}-contract`, type: 'contract', name: `${project.name}云资源与运维服务合同`, expireDate: day(20 + index * 12), remindDays: 30, receiverUsers: [project.owner], status: 'valid', remark: '年度续约待确认', projectId: project.id, createdAt: day(-260), updatedAt: now },
    { id: `mock-cert-${project.code}-cert`, type: 'compliance_cert', name: `${project.name}数据安全评估材料`, expireDate: day(45 + index * 16), remindDays: 30, receiverUsers: [project.owner, 'local-admin'], status: index % 2 === 0 ? 'renewing' : 'valid', remark: '用于合规验收和项目审计', projectId: project.id, createdAt: day(-180), updatedAt: now },
    { id: `mock-cert-${project.code}-license`, type: 'license', name: `${project.name}软件与模型授权`, expireDate: day(70 + index * 18), remindDays: 45, receiverUsers: [project.owner], status: 'valid', remark: '纳入到期提醒', projectId: project.id, createdAt: day(-120), updatedAt: now },
  ]);
}

function makeGeneratedResourceUtilizationRows(): Array<Record<string, any>> {
  const resources = [
    { type: 'EC2', name: '合规 API 计算实例', spec: 'c6i.2xlarge', cpu: 22, memory: 38 },
    { type: 'RDS', name: '合规审计数据库', spec: 'db.r6g.4xlarge', cpu: 31, memory: 44 },
    { type: 'EKS', name: '合规同步任务集群', spec: 'm6i.large x 6', cpu: 18, memory: 33 },
  ];
  return generatedMockProjects.flatMap((project, projectIndex) => resources.map((item, index) => ({
    id: `mock-util-${project.code}-${item.type}`,
    resourceId: `${project.code.toLowerCase()}-${item.type.toLowerCase()}-util`,
    resourceName: `${project.name}${item.name}`,
    resourceType: item.type,
    vendor: 'AWS',
    instanceType: item.spec,
    region: 'cn-north-1',
    cpuAvg7D: item.cpu + projectIndex * 3 + index,
    cpuAvg30D: item.cpu + projectIndex * 2,
    cpuMax7D: item.cpu + 35 + projectIndex * 2,
    memoryAvg7D: item.memory + projectIndex * 2,
    memoryAvg30D: item.memory + projectIndex,
    networkIn7D: 120 + projectIndex * 30 + index * 20,
    networkOut7D: 80 + projectIndex * 24 + index * 18,
    riCoverage: index === 0 ? 'on_demand' : 'partial',
    spCoverage: index === 2 ? 'none' : 'partial',
    status: 'running',
    projectId: project.id,
    dataSource: 'mock',
    createdAt: day(-7),
    updatedAt: now,
  })));
}

const demoRows: Record<string, Array<Record<string, any>>> = {
  project: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      projectCode: 'BMW-AD-001',
      projectName: '宝马自动驾驶合规平台',
      status: 'active',
      startDate: day(-120),
      endDate: day(120),
      owner: 'local-admin',
      members: [{ userId: 'local-admin', role: 'maintainer' }],
      remark: 'L3 自动驾驶数据、工单 SLA 与运营合规统一管理',
      createdAt: day(-120),
      updatedAt: now,
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      projectCode: 'QCOM-AD-002',
      projectName: '高通自动驾驶合规云成本平台',
      status: 'active',
      startDate: day(-90),
      endDate: day(60),
      owner: 'local-admin',
      members: [{ userId: 'local-admin', role: 'maintainer' }],
      remark: '智驾芯片仿真云资源账单、归因与优化闭环',
      createdAt: day(-90),
      updatedAt: now,
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      projectCode: 'MB-CV-003',
      projectName: '奔驰车联网资产合规台账',
      status: 'planning',
      startDate: day(-20),
      endDate: day(180),
      owner: 'local-admin',
      members: [{ userId: 'local-admin', role: 'viewer' }],
      remark: '车联网云资源、边缘节点与 CMDB 主数据同步',
      createdAt: day(-20),
      updatedAt: now,
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      projectCode: 'NIO-DATA-004',
      projectName: '蔚来车端数据出境评估项目',
      status: 'active',
      startDate: day(-45),
      endDate: day(75),
      owner: 'ops-maintainer',
      members: [{ userId: 'ops-maintainer', role: 'maintainer' }, { userId: 'readonly-user', role: 'viewer' }],
      remark: '车端日志、道路采集数据出境评估与整改闭环',
      createdAt: day(-45),
      updatedAt: now,
    },
    {
      id: '55555555-5555-4555-8555-555555555555',
      projectCode: 'BOSCH-FIN-005',
      projectName: '博世智能座舱财务合规项目',
      status: 'suspended',
      startDate: day(-180),
      endDate: day(30),
      owner: 'fin-user',
      members: [{ userId: 'fin-user', role: 'maintainer' }],
      remark: '智能座舱交付合同、回款节点与财务凭证统一归档',
      createdAt: day(-180),
      updatedAt: now,
    },
    {
      id: '66666666-6666-4666-8666-666666666666',
      projectCode: 'MBLY-ARCH-006',
      projectName: 'Mobileye 自动驾驶资源优化治理',
      status: 'completed',
      startDate: day(-260),
      endDate: day(-15),
      owner: 'asset-owner',
      members: [{ userId: 'asset-owner', role: 'maintainer' }],
      remark: '自动驾驶仿真与感知训练低利用率资源治理',
      createdAt: day(-260),
      updatedAt: now,
    },
  ],
  project_finance: [
    {
      id: 'fa111111-1111-4111-8111-111111111111',
      projectId: '11111111-1111-4111-8111-111111111111',
      financeType: 'receipt',
      month: '2026-05',
      plannedProgress: { nodes: [{ date: '2026-05-10', amount: 120000 }, { date: '2026-06-10', amount: 180000 }] },
      actualProgress: { nodes: [{ date: '2026-05-12', amount: 100000, status: 'delayed', delayedDate: '2026-05-12' }] },
      deviationRate: 18,
      plannedHours: 0,
      actualHours: 0,
      createdAt: day(-30),
      updatedAt: now,
    },
    {
      id: 'fa222222-2222-4222-8222-222222222222',
      projectId: '11111111-1111-4111-8111-111111111111',
      financeType: 'payment',
      supplierName: '云服务供应商',
      month: '2026-05',
      plannedProgress: { nodes: [{ date: '2026-05-20', amount: 80000 }] },
      actualProgress: { nodes: [{ date: '2026-05-20', amount: 80000, status: 'completed' }] },
      deviationRate: 0,
      plannedHours: 0,
      actualHours: 0,
      createdAt: day(-28),
      updatedAt: now,
    },
    {
      id: 'fa333333-3333-4333-8333-333333333333',
      projectId: '22222222-2222-4222-8222-222222222222',
      financeType: 'manhour',
      month: '2026-05',
      plannedProgress: null,
      actualProgress: null,
      deviationRate: 12,
      plannedHours: 1200,
      actualHours: 980,
      createdAt: day(-25),
      updatedAt: now,
    },
    ...makeGeneratedProjectFinanceRows(),
  ],
  hardware_asset: [
    { id: 'ha-1', assetCode: 'HW-DB-001', assetName: '合规数据库服务器', type: 'server', sourceSystem: 'CMDB', externalId: 'CMDB-HW-1001', lifecycleStage: 'online', lastDiscoveredAt: day(-2), lastActiveAt: day(-1), location: '北京亦庄机房 A02', manufacturer: 'Dell', model: 'PowerEdge R750', serialNumber: 'DL-AD-750-001', businessSystem: '宝马自动驾驶合规平台', department: '合规交付中心', maintainer: 'local-admin', supplierName: '戴尔中国企业服务', supplierContact: 'dell-enterprise@demo.local', contractName: '宝马自动驾驶合规平台硬件采购合同', contractNo: 'BMW-AD-HW-2025-001', contractExpireDate: day(45), certificateName: '等保测评整改证明', certificateNo: 'DJCP-BMW-2026-01', certificateExpireDate: day(180), licenseName: '数据库商业授权', licenseNo: 'DB-LIC-BMW-001', licenseExpireDate: day(80), maintenanceVendor: '戴尔 ProSupport', maintenanceLevel: '7x24', riskLevel: 'high', riskReason: '承载重要数据处理任务，需要补齐数据分级和访问审计。', isSensitive: true, dataCategory: '重要数据', complianceTags: ['重要数据', '自动驾驶', '审计留痕'], purchaseDate: day(-600), maintenanceExpireDate: day(20), status: 'in_use', owner: 'local-admin', projectId: '11111111-1111-4111-8111-111111111111', createdAt: day(-600), updatedAt: now },
    { id: 'ha-2', assetCode: 'HW-NET-002', assetName: '核心交换机', type: 'network', sourceSystem: 'CMDB', externalId: 'CMDB-HW-1002', lifecycleStage: 'online', lastDiscoveredAt: day(-4), lastActiveAt: day(-1), location: '上海张江机房 B01', manufacturer: 'Huawei', model: 'CloudEngine S6730', serialNumber: 'HW-SW-6730-002', businessSystem: '丰田车联网地理围栏合规', department: '基础设施部', maintainer: 'local-admin', riskLevel: 'medium', riskReason: '核心链路资产，需保持配置基线和变更记录完整。', isSensitive: false, dataCategory: '网络配置', complianceTags: ['网络安全', '配置基线'], purchaseDate: day(-500), maintenanceExpireDate: day(120), status: 'in_use', owner: 'local-admin', projectId: '33333333-3333-4333-8333-333333333333', createdAt: day(-500), updatedAt: now },
    { id: 'ha-3', assetCode: 'HW-FW-003', assetName: '数据出境边界防火墙', type: 'firewall', sourceSystem: 'CMDB', externalId: 'CMDB-HW-1003', lifecycleStage: 'changing', lastDiscoveredAt: day(-1), lastActiveAt: day(-1), location: '深圳前海机房 C03', manufacturer: 'Palo Alto', model: 'PA-3220', serialNumber: 'PA-EGRESS-003', businessSystem: '蔚来数据出境评估平台', department: '数据安全部', maintainer: 'ops-maintainer', supplierName: 'Palo Alto Networks', supplierContact: 'pan-support@demo.local', contractName: '蔚来出境边界防护服务合同', contractNo: 'NIO-EGRESS-FW-2026', contractExpireDate: day(58), certificateName: '数据出境安全评估材料', certificateNo: 'EGRESS-ASSESS-NIO-01', certificateExpireDate: day(28), licenseName: '威胁防护订阅', licenseNo: 'TP-LIC-NIO-003', licenseExpireDate: day(45), maintenanceVendor: 'Palo Alto Premium Support', maintenanceLevel: 'Premium', riskLevel: 'critical', riskReason: '边界策略变更频繁，且与出境链路关联，需要优先复核。', isSensitive: true, dataCategory: '出境链路', complianceTags: ['数据出境', '边界防护', '访问控制'], purchaseDate: day(-320), maintenanceExpireDate: day(45), status: 'maintenance', owner: 'ops-maintainer', projectId: '44444444-4444-4444-8444-444444444444', createdAt: day(-320), updatedAt: now },
    { id: 'ha-4', assetCode: 'HW-ST-004', assetName: '财务归档存储阵列', type: 'storage', sourceSystem: 'CMDB', externalId: 'CMDB-HW-1004', lifecycleStage: 'retiring', lastDiscoveredAt: day(-12), lastActiveAt: day(-95), location: '北京亦庄机房 A05', manufacturer: 'NetApp', model: 'AFF A250', serialNumber: 'NA-FIN-250-004', businessSystem: '法雷奥 VV 线下合规', department: '财务运营部', maintainer: 'fin-user', riskLevel: 'medium', riskReason: '近 90 天低活跃，建议确认归档保留周期后迁移低频存储。', isSensitive: true, dataCategory: '财务凭证', complianceTags: ['财务数据', '归档数据'], purchaseDate: day(-430), maintenanceExpireDate: day(240), status: 'idle', owner: 'fin-user', projectId: '55555555-5555-4555-8555-555555555555', createdAt: day(-430), updatedAt: now },
    ...makeGeneratedAssetRows('hardware'),
  ],
  cloud_asset: [
    { id: 'ca-1', resourceId: 'i-ops-001', resourceName: '运维 API 集群', type: 'ecs', vendor: 'AWS', accountId: '10001', sourceSystem: 'AWS Config', externalId: 'arn:aws:ec2:cn-north-1:10001:instance/i-ops-001', lifecycleStage: 'online', lastDiscoveredAt: day(-1), lastActiveAt: day(-1), region: 'cn-north-1', availabilityZone: 'cn-north-1a', vpcId: 'vpc-bmw-prod', subnetId: 'subnet-api-a', privateIp: '10.10.12.21', publicIp: '52.82.10.21', instanceSpec: 'c6i.2xlarge', businessSystem: '宝马自动驾驶合规平台', department: '平台运维部', maintainer: 'local-admin', belongCompany: '四维图新', costCenter: 'OPS', billingAccountId: 'payer-1', budgetCode: 'BMW-AD-OPS-2026', riskLevel: 'medium', riskReason: '外网 API 暴露，需要持续跟踪安全组和告警。', isSensitive: false, dataCategory: '接口服务', dataPurpose: '合规 API 服务', isCrossBorder: false, isExternallyShared: true, complianceTags: ['API', '网络安全'], owner: 'local-admin', status: 'running', projectId: '11111111-1111-4111-8111-111111111111', createdAt: day(-80), updatedAt: now },
    { id: 'ca-2', resourceId: 'rds-cost-002', resourceName: '成本分析数据库', type: 'rds', vendor: 'AWS', accountId: '10002', sourceSystem: 'AWS Config', externalId: 'arn:aws:rds:cn-north-1:10002:db:rds-cost-002', lifecycleStage: 'online', lastDiscoveredAt: day(-1), lastActiveAt: day(-1), region: 'cn-north-1', availabilityZone: 'cn-north-1b', vpcId: 'vpc-qcom-fin', subnetId: 'subnet-db-b', privateIp: '10.20.8.15', publicIp: '', instanceSpec: 'db.r6g.4xlarge', businessSystem: '高通自动驾驶合规云成本平台', department: '财务分析部', maintainer: 'local-admin', supplierName: 'AWS 中国', supplierContact: 'aws-qcom@demo.local', belongCompany: '四维图新', costCenter: 'FIN', billingAccountId: 'payer-1', budgetCode: 'QCOM-COST-2026', contractName: '高通自动驾驶云成本平台 AWS 服务合同', contractNo: 'QCOM-AWS-2026-01', contractExpireDate: day(35), certificateName: '云服务安全责任说明', certificateNo: 'AWS-SR-QCOM-01', certificateExpireDate: day(260), licenseName: 'RDS 数据库服务授权', licenseNo: 'RDS-LIC-QCOM-002', licenseExpireDate: day(120), maintenanceVendor: 'AWS 企业支持', maintenanceLevel: 'Enterprise', maintenanceExpireDate: day(35), riskLevel: 'high', riskReason: '成本异常与规格偏高同时存在，需要降配评估。', isSensitive: true, dataCategory: '财务成本数据', dataPurpose: '云成本分析', isCrossBorder: false, isExternallyShared: false, complianceTags: ['财务数据', '成本数据'], owner: 'local-admin', status: 'running', projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-70), updatedAt: now },
    { id: 'ca-3', resourceId: 'tos-bill-003', resourceName: '账单对象存储桶', type: 'object_storage', vendor: 'Volcengine', accountId: '20001', sourceSystem: 'Volcengine TOS', externalId: 'tos://fin-bill-archive', lifecycleStage: 'online', lastDiscoveredAt: day(-1), lastActiveAt: day(-7), region: 'cn-beijing', availabilityZone: '', vpcId: '', subnetId: '', privateIp: '', publicIp: '', instanceSpec: '标准存储 18TB', businessSystem: '法雷奥 VV 线下合规', department: '财务运营部', maintainer: 'fin-user', supplierName: '火山引擎', supplierContact: 'volc-valeo@demo.local', belongCompany: '四维图新', costCenter: 'FIN', billingAccountId: 'payer-2', budgetCode: 'VALEO-VV-FIN-2026', contractName: 'Valeo/VV 线下合规 TOS 账单归档合同', contractNo: 'VALEO-TOS-2026-01', contractExpireDate: day(75), certificateName: '对象存储数据安全承诺函', certificateNo: 'TOS-SEC-VALEO-01', certificateExpireDate: day(55), licenseName: '对象存储服务授权', licenseNo: 'TOS-LIC-VALEO-003', licenseExpireDate: day(75), maintenanceVendor: '火山引擎企业支持', maintenanceLevel: '标准支持', maintenanceExpireDate: day(75), riskLevel: 'medium', riskReason: '归档数据低频访问，建议配置生命周期转低频。', isSensitive: true, dataCategory: '财务凭证', dataPurpose: '账单归档', isCrossBorder: false, isExternallyShared: false, complianceTags: ['财务数据', '对象存储', '归档'], owner: 'fin-user', status: 'running', projectId: '55555555-5555-4555-8555-555555555555', createdAt: day(-50), updatedAt: now },
    { id: 'ca-4', resourceId: 'eks-cmdb-004', resourceName: 'CMDB 同步任务集群', type: 'kubernetes', vendor: 'AWS', accountId: '10003', sourceSystem: 'AWS EKS', externalId: 'arn:aws:eks:cn-north-1:10003:cluster/eks-cmdb-004', lifecycleStage: 'online', lastDiscoveredAt: day(-1), lastActiveAt: day(-1), region: 'cn-north-1', availabilityZone: 'multi-az', vpcId: 'vpc-cmdb-sync', subnetId: 'subnet-eks', privateIp: '10.30.2.10', publicIp: '', instanceSpec: 'm6i.large x 6', businessSystem: '丰田车联网地理围栏合规', department: '资产管理部', maintainer: 'asset-owner', belongCompany: '四维图新', costCenter: 'ASSET', billingAccountId: 'payer-1', budgetCode: 'TOYOTA-CMDB-2026', riskLevel: 'low', riskReason: '同步链路稳定，当前无高风险。', isSensitive: false, dataCategory: '资产主数据', dataPurpose: 'CMDB 同步', isCrossBorder: false, isExternallyShared: false, complianceTags: ['资产主数据'], owner: 'asset-owner', status: 'running', projectId: '33333333-3333-4333-8333-333333333333', createdAt: day(-35), updatedAt: now },
    { id: 'ca-5', resourceId: 'rds-data-005', resourceName: '数据出境审计库', type: 'rds', vendor: 'AWS', accountId: '10004', sourceSystem: 'AWS Config', externalId: 'arn:aws:rds:cn-north-1:10004:db:rds-data-005', lifecycleStage: 'changing', lastDiscoveredAt: day(-1), lastActiveAt: day(-1), region: 'cn-north-1', availabilityZone: 'cn-north-1a', vpcId: 'vpc-egress-audit', subnetId: 'subnet-db-a', privateIp: '10.40.6.18', publicIp: '', instanceSpec: 'db.r6g.2xlarge', businessSystem: '蔚来数据出境评估平台', department: '数据安全部', maintainer: 'ops-maintainer', belongCompany: '四维图新', costCenter: 'DATA', billingAccountId: 'payer-1', budgetCode: 'NIO-EGRESS-2026', riskLevel: 'critical', riskReason: '审计库与出境评估材料强相关，IOPS 异常需联动告警排查。', isSensitive: true, dataCategory: '出境审计数据', dataPurpose: '出境评估与留痕', isCrossBorder: true, isExternallyShared: false, complianceTags: ['数据出境', '重要数据', '审计留痕'], owner: 'ops-maintainer', status: 'running', projectId: '44444444-4444-4444-8444-444444444444', createdAt: day(-18), updatedAt: now },
    ...makeGeneratedAssetRows('cloud'),
  ],
  cloud_cost: [
    { id: 'cc-1', accountId: '10001', resourceType: 'ecs', costDate: day(-4), amount: 12600, belongCompany: '四维图新', costCenter: 'OPS', owner: 'local-admin', isAnomaly: false, invoiceId: 'INV-001', payerAccountId: 'payer-1', linkedAccountId: '10001', linkedAccountName: '生产账号', recordType: 'LinkedLineItem', productCode: 'AmazonEC2', productName: 'Elastic Compute Cloud', usageType: 'BoxUsage', itemDescription: 'API 集群计算费用', usageQuantity: 320, costBeforeTax: 12600, credits: 0, taxAmount: 0, taxType: 'none', totalCost: 12600, currencyCode: 'CNY', projectId: '11111111-1111-4111-8111-111111111111', createdAt: day(-4), updatedAt: now },
    { id: 'cc-2', accountId: '10002', resourceType: 'rds', costDate: day(-3), amount: 21800, belongCompany: '四维图新', costCenter: 'FIN', owner: 'local-admin', isAnomaly: true, invoiceId: 'INV-002', payerAccountId: 'payer-1', linkedAccountId: '10002', linkedAccountName: '成本账号', recordType: 'LinkedLineItem', productCode: 'AmazonRDS', productName: 'Relational Database Service', usageType: 'InstanceUsage', itemDescription: '成本库规格偏高', usageQuantity: 720, costBeforeTax: 21800, credits: 0, taxAmount: 0, taxType: 'none', totalCost: 21800, currencyCode: 'CNY', projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-3), updatedAt: now },
    { id: 'cc-3', accountId: '20001', resourceType: 'object_storage', costDate: day(-2), amount: 6800, belongCompany: '四维图新', costCenter: 'FIN', owner: 'fin-user', isAnomaly: false, invoiceId: 'INV-003', payerAccountId: 'payer-2', linkedAccountId: '20001', linkedAccountName: '火山账单账号', recordType: 'LinkedLineItem', productCode: 'VolcengineTOS', productName: '对象存储 TOS', usageType: 'StorageUsage', itemDescription: '财务凭证归档存储', usageQuantity: 1800, costBeforeTax: 6800, credits: 0, taxAmount: 408, taxType: 'VAT', totalCost: 7208, currencyCode: 'CNY', projectId: '55555555-5555-4555-8555-555555555555', createdAt: day(-2), updatedAt: now },
    { id: 'cc-4', accountId: '10004', resourceType: 'rds', costDate: day(-1), amount: 14200, belongCompany: '四维图新', costCenter: 'DATA', owner: 'ops-maintainer', isAnomaly: true, invoiceId: 'INV-004', payerAccountId: 'payer-1', linkedAccountId: '10004', linkedAccountName: '数据安全账号', recordType: 'LinkedLineItem', productCode: 'AmazonRDS', productName: 'Relational Database Service', usageType: 'InstanceUsage', itemDescription: '审计库 IOPS 峰值费用异常', usageQuantity: 520, costBeforeTax: 14200, credits: 0, taxAmount: 852, taxType: 'VAT', totalCost: 15052, currencyCode: 'CNY', projectId: '44444444-4444-4444-8444-444444444444', createdAt: day(-1), updatedAt: now },
    ...makeGeneratedCloudCostRows(),
  ],
  cost_optimization: [
    { id: 'co-1', productCode: 'AmazonRDS', productName: 'RDS 数据库', category: 'oversized', currentSpec: 'db.r6g.4xlarge', recommendedSpec: 'db.r6g.2xlarge', monthlyCostBefore: 21800, monthlyCostAfter: 13200, monthlySavings: 8600, suggestion: 'CPU 与内存利用率连续 30 天低于 35%，建议降配并保留快照回滚。', status: 'pending', projectId: '22222222-2222-4222-8222-222222222222', detectTime: day(-1), createdAt: day(-1), updatedAt: now },
    { id: 'co-2', productCode: 'AmazonEC2', productName: 'ECS 计算实例', category: 'reserved_candidate', currentSpec: '按量付费', recommendedSpec: '一年期节省计划', monthlyCostBefore: 12600, monthlyCostAfter: 9600, monthlySavings: 3000, suggestion: '稳定运行负载适合购买 Savings Plan。', status: 'adopted', projectId: '11111111-1111-4111-8111-111111111111', detectTime: day(-2), createdAt: day(-2), updatedAt: now },
    { id: 'co-3', productCode: 'VolcengineTOS', productName: '对象存储', category: 'idle_resource', currentSpec: '标准存储 18TB', recommendedSpec: '低频存储 12TB + 清理过期对象', monthlyCostBefore: 6800, monthlyCostAfter: 4100, monthlySavings: 2700, suggestion: '近 90 天访问量低，建议生命周期策略自动转低频并清理历史临时文件。', status: 'pending', projectId: '55555555-5555-4555-8555-555555555555', detectTime: day(-1), createdAt: day(-1), updatedAt: now },
    ...makeGeneratedOptimizationRows(),
  ],
  platform_health: [
    { id: 'ph-1', score: 92, slaAvailability: 99.95, slaReachRate: 96, mttr: 28, responseTime: 180, resourceType: 'api', ticketType: 'incident', statisticDate: day(-1).toISOString().slice(0, 10), projectId: '11111111-1111-4111-8111-111111111111', createdAt: day(-1), updatedAt: now },
    { id: 'ph-2', score: 91, slaAvailability: 99.92, slaReachRate: 95, mttr: 34, responseTime: 170, resourceType: 'release', ticketType: 'change', statisticDate: day(-1).toISOString().slice(0, 10), projectId: '11111111-1111-4111-8111-111111111111', createdAt: day(-1), updatedAt: now },
    { id: 'ph-3', score: 89, slaAvailability: 99.90, slaReachRate: 93, mttr: 42, responseTime: 190, resourceType: 'service_desk', ticketType: 'service_request', statisticDate: day(-1).toISOString().slice(0, 10), projectId: '11111111-1111-4111-8111-111111111111', createdAt: day(-1), updatedAt: now },
    { id: 'ph-4', score: 86, slaAvailability: 99.8, slaReachRate: 91, mttr: 45, responseTime: 240, resourceType: 'database', ticketType: 'incident', statisticDate: day(-2).toISOString().slice(0, 10), projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-2), updatedAt: now },
    { id: 'ph-5', score: 90, slaAvailability: 99.88, slaReachRate: 94, mttr: 36, responseTime: 205, resourceType: 'cost_change', ticketType: 'change', statisticDate: day(-2).toISOString().slice(0, 10), projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-2), updatedAt: now },
    { id: 'ph-6', score: 87, slaAvailability: 99.80, slaReachRate: 91, mttr: 48, responseTime: 240, resourceType: 'cost_service', ticketType: 'service_request', statisticDate: day(-2).toISOString().slice(0, 10), projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-2), updatedAt: now },
    ...makeGeneratedPlatformHealthRows(),
  ],
  compliance_alert: [
    { id: 'al-1', alertType: 'abnormal_access', alertTime: day(-5), level: 'high', content: '对象存储账单桶出现非白名单来源访问', status: 'pending', projectId: '11111111-1111-4111-8111-111111111111', createdAt: day(-5), updatedAt: now },
    { id: 'al-2', alertType: 'network_boundary', alertTime: day(-8), level: 'medium', content: '测绘数据服务边界策略缺少公网访问审批记录', status: 'processed', projectId: '33333333-3333-4333-8333-333333333333', createdAt: day(-8), updatedAt: now },
    { id: 'al-3', alertType: 'permission_change', alertTime: day(-15), level: 'medium', content: '项目维护者新增高权限角色未补充审批单', status: 'pending', projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-15), updatedAt: now },
    { id: 'al-4', alertType: 'network_boundary', alertTime: day(-36), level: 'high', content: '自动驾驶仿真平台跨区域接口未绑定网络边界规则', status: 'pending', projectId: '44444444-4444-4444-8444-444444444444', createdAt: day(-36), updatedAt: now },
    { id: 'al-5', alertType: 'abnormal_access', alertTime: day(-65), level: 'medium', content: '训练数据归档目录出现夜间批量下载异常', status: 'processed', projectId: '55555555-5555-4555-8555-555555555555', createdAt: day(-65), updatedAt: now },
    { id: 'al-6', alertType: 'permission_change', alertTime: day(-95), level: 'low', content: '只读用户临时加入成本配置维护权限', status: 'processed', projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-95), updatedAt: now },
    ...makeGeneratedComplianceAlertRows(),
  ],
  resource_alert: [
    { id: 'ra-1', resourceName: '运维 API 集群', resourceType: 'ecs', alertLevel: 'critical', alertContent: 'CPU 连续 10 分钟超过 90%', status: 'firing', alertTime: day(-1), resolvedTime: null, projectId: '11111111-1111-4111-8111-111111111111', createdAt: day(-1), updatedAt: now },
    { id: 'ra-2', resourceName: '成本分析数据库', resourceType: 'rds', alertLevel: 'warning', alertContent: '连接数接近上限', status: 'resolved', alertTime: day(-3), resolvedTime: day(-2), projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-3), updatedAt: now },
    ...makeGeneratedResourceAlertRows(),
  ],
  contract_certificate: [
    { id: 'cert-1', type: 'contract', name: '云服务采购合同', expireDate: day(35), remindDays: 30, receiverUsers: ['local-admin'], status: 'valid', remark: '年度续约待确认', projectId: '22222222-2222-4222-8222-222222222222', createdAt: day(-300), updatedAt: now },
    { id: 'cert-2', type: 'compliance_cert', name: '测绘资质证书', expireDate: day(18), remindDays: 30, receiverUsers: ['local-admin'], status: 'renewing', remark: '正在准备续期材料', projectId: '33333333-3333-4333-8333-333333333333', createdAt: day(-500), updatedAt: now },
    ...makeGeneratedContractRows(),
  ],
  resource_utilization: [
    ...makeGeneratedResourceUtilizationRows(),
  ],
  cost_config_rule: [
    { id: 'cfg-1', ruleType: 'cmdb_connection', dimension: 'cloud_asset', sourceKey: 'cmdb-prod', targetValue: JSON.stringify({ name: 'CMDB 生产环境', baseUrl: 'https://cmdb.example.com/api', authType: 'bearer_token', authCredential: '[REDACTED]', requestTimeout: 10000, pageSize: 200, enabled: true }), description: 'CMDB 主数据连接' },
    { id: 'cfg-2', ruleType: 'cmdb_field_mapping', dimension: 'cloud_asset', sourceKey: 'cloud-resource-id', targetValue: JSON.stringify({ assetType: 'cloud', localField: 'resourceId', cmdbField: 'resource_id' }), description: '云资产字段映射：资源ID' },
    { id: 'cfg-3', ruleType: 'cmdb_field_mapping', dimension: 'cloud_asset', sourceKey: 'cloud-resource-name', targetValue: JSON.stringify({ assetType: 'cloud', localField: 'resourceName', cmdbField: 'name' }), description: '云资产字段映射：资源名称' },
    { id: 'cfg-10', ruleType: 'cmdb_field_mapping', dimension: 'hardware_asset', sourceKey: 'hardware-asset-code', targetValue: JSON.stringify({ assetType: 'hardware', localField: 'assetCode', cmdbField: 'asset_code' }), description: '硬件资产字段映射：资产编号' },
    { id: 'cfg-11', ruleType: 'cmdb_sync_config', dimension: 'cloud_asset', sourceKey: 'daily-cloud-sync', targetValue: JSON.stringify({ name: '每日云资产同步', connectionName: 'cmdb-prod', assetType: 'cloud', apiPath: '/assets/cloud', incrementalField: 'updated_at', filterParams: '{}', projectMatchField: 'project_code', projectMappings: [{ cmdbValue: 'BMW-AD-001', projectId: '11111111-1111-4111-8111-111111111111' }], conflictStrategy: 'latest_wins', syncCron: '0 2 * * *', enabled: true }), description: 'CMDB 云资产同步策略' },
    { id: 'cfg-4', ruleType: 'health_connection', dimension: 'platform_health', sourceKey: 'itsm-health', targetValue: JSON.stringify({ name: 'ITSM 工单系统', baseUrl: 'https://itsm.example.com/api', authType: 'api_key', authCredential: '[REDACTED]', requestTimeout: 10000, pageSize: 100, enabled: true }), description: '健康度数据源连接配置' },
    { id: 'cfg-5', ruleType: 'health_sync_config', dimension: 'platform_health', sourceKey: 'health-daily-sync', targetValue: JSON.stringify({ name: '健康度每日同步', connectionName: 'itsm-health', apiPath: '/sla/metrics', incrementalField: 'statisticDate', filterParams: '{}', projectMatchField: 'projectCode', projectMappings: [], conflictStrategy: 'latest_wins', syncCron: '0 1 * * *', enabled: true }), description: '健康度同步策略' },
    { id: 'cfg-12', ruleType: 'health_field_mapping', dimension: 'platform_health', sourceKey: 'health-sla-availability', targetValue: JSON.stringify({ localField: 'slaAvailability', remoteField: 'sla_availability' }), description: '健康度字段映射：可用性' },
    { id: 'cfg-13', ruleType: 'health_field_mapping', dimension: 'platform_health', sourceKey: 'health-mttr', targetValue: JSON.stringify({ localField: 'mttr', remoteField: 'mttr' }), description: '健康度字段映射：MTTR' },
    { id: 'cfg-6', ruleType: 'compliance_connection', dimension: 'compliance_alert', sourceKey: 'compliance-alert-api', targetValue: JSON.stringify({ name: '合规告警系统', baseUrl: 'https://compliance.example.com/api', authType: 'bearer_token', authCredential: '[REDACTED]', requestTimeout: 10000, pageSize: 100, enabled: true }), description: '合规告警数据源连接配置' },
    { id: 'cfg-14', ruleType: 'compliance_field_mapping', dimension: 'compliance_alert', sourceKey: 'compliance-alert-type', targetValue: JSON.stringify({ localField: 'alertType', remoteField: 'type' }), description: '合规告警字段映射：类型' },
    { id: 'cfg-15', ruleType: 'compliance_field_mapping', dimension: 'compliance_alert', sourceKey: 'compliance-level', targetValue: JSON.stringify({ localField: 'level', remoteField: 'severity' }), description: '合规告警字段映射：等级' },
    { id: 'cfg-18', ruleType: 'compliance_sync_config', dimension: 'compliance_alert', sourceKey: 'compliance-daily-sync', targetValue: JSON.stringify({ name: '合规告警每日同步', connectionName: 'compliance-alert-api', apiPath: '/alerts', incrementalField: 'alertTime', filterParams: '{}', projectMatchField: 'projectCode', projectMappings: [], conflictStrategy: 'latest_wins', syncCron: '0 3 * * *', enabled: true }), description: '合规告警同步策略' },
    { id: 'cfg-7', ruleType: 'alert_connection', dimension: 'resource_alert', sourceKey: 'prometheus-alert', targetValue: JSON.stringify({ name: 'Prometheus Alertmanager', baseUrl: 'https://alert.example.com/api', authType: 'api_key', authCredential: '[REDACTED]', requestTimeout: 8000, pageSize: 100, enabled: true }), description: '资源告警数据源连接配置' },
    { id: 'cfg-16', ruleType: 'alert_field_mapping', dimension: 'resource_alert', sourceKey: 'alert-resource-name', targetValue: JSON.stringify({ localField: 'resourceName', remoteField: 'labels.instance' }), description: '资源告警字段映射：资源名称' },
    { id: 'cfg-17', ruleType: 'alert_field_mapping', dimension: 'resource_alert', sourceKey: 'alert-level', targetValue: JSON.stringify({ localField: 'alertLevel', remoteField: 'labels.severity' }), description: '资源告警字段映射：等级' },
    { id: 'cfg-19', ruleType: 'alert_sync_config', dimension: 'resource_alert', sourceKey: 'alert-realtime-sync', targetValue: JSON.stringify({ name: '资源告警同步', connectionName: 'prometheus-alert', apiPath: '/api/v2/alerts', incrementalField: 'startsAt', filterParams: '{}', projectMatchField: 'labels.project_code', projectMappings: [], conflictStrategy: 'latest_wins', syncCron: '*/10 * * * *', enabled: true }), description: '资源告警同步策略' },
    { id: 'cfg-8', ruleType: 'storage_sync', dimension: 'cost_center', sourceKey: 'aws-bill-s3', targetValue: JSON.stringify({ name: 'AWS 账单 S3', projectId: '22222222-2222-4222-8222-222222222222', provider: 'aws_s3', bucketName: 'demo-cur-bucket', region: 'cn-north-1', accessKeyId: '[REDACTED]', secretAccessKey: '[REDACTED]', roleArn: '', endpoint: '', filePathPrefix: 'cur/', schedule: '0 9 * * *', enabled: true }), description: JSON.stringify({ provider: 'aws_s3' }) },
    { id: 'cfg-9', ruleType: 'optimization_cloud_api', dimension: 'cloud_asset', sourceKey: 'aws-optimization-api', targetValue: JSON.stringify({ name: 'AWS 成本优化 API', provider: 'aws', accessKeyId: '[REDACTED]', secretAccessKey: '[REDACTED]', region: 'cn-north-1', roleArn: '', enabled: true }), description: '优化数据源：云 API' },
  ],
  regulation_update: [
    { id: 'reg-1', title: '汽车数据安全管理若干规定（试行）', category: 'data_security', summary: '明确汽车数据处理者在重要数据、个人信息、车外数据等场景下的数据安全管理要求。', sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/2021-09/12/content_5640023.htm', publishDate: day(-6), status: 'published', createdAt: day(-6), updatedAt: now },
    { id: 'reg-2', title: '促进和规范数据跨境流动规定', category: 'data_security', summary: '明确数据出境安全评估、个人信息出境标准合同、个人信息保护认证等跨境流动规则。', sourceUrl: 'https://www.cac.gov.cn/2024-03/22/c_1712776611775634.htm', publishDate: day(-12), status: 'published', createdAt: day(-12), updatedAt: now },
    { id: 'reg-3', title: '智能网联汽车准入和上路通行试点通知', category: 'autonomous_driving', summary: '明确智能网联汽车准入、上路通行试点、运行安全和责任边界等管理要求。', sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202311/content_6915788.htm', publishDate: day(-16), status: 'published', createdAt: day(-16), updatedAt: now },
    { id: 'reg-4', title: '智能网联汽车测绘地理信息安全管理通知', category: 'geo_compliance', summary: '明确智能网联汽车测绘地理信息数据采集、存储、传输、处理和对外提供的安全管理边界。', sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202407/content_6965227.htm', publishDate: day(-20), status: 'published', createdAt: day(-20), updatedAt: now },
  ],
  industry_dynamic: [
    { id: 'dyn-1', title: '智能网联汽车准入试点进入合规落地阶段', category: 'connected_vehicle', dynamicType: 'regulatory_update', summary: '准入试点要求企业把车辆运行安全、数据安全、网络安全和事故处置能力纳入闭环管理。', sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202311/content_6915788.htm', publishDate: day(-3), status: 'published', createdAt: day(-3), updatedAt: now },
    { id: 'dyn-2', title: '智能网联汽车测绘地理信息安全管理要求强化', category: 'geo_info', dynamicType: 'warning_case', summary: '车端道路采集、地图要素提取、云端加工和对外提供需要形成资质、审批、留痕和访问控制闭环。', sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202407/content_6965227.htm', publishDate: day(-7), status: 'published', createdAt: day(-7), updatedAt: now },
  ],
};

function tableName(table: unknown): string {
  if (!table || typeof table !== 'object') return '';
  const symbol = Object.getOwnPropertySymbols(table).find((item) => item.toString() === 'Symbol(drizzle:Name)');
  return symbol ? String((table as Record<symbol, unknown>)[symbol]) : '';
}

function toRowKey(columnName: string): string {
  if (columnName.startsWith('_')) {
    return columnName.slice(1).replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
  }
  return columnName.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
}

function getColumnName(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const column = value as Record<string, unknown>;
  return typeof column.name === 'string' && 'table' in column ? column.name : null;
}

function getParamValue(value: unknown): unknown {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  return record.constructor?.name === 'Param' ? record.value : undefined;
}

function stringifyChunk(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  const record = value as Record<string, unknown>;
  if (record.constructor?.name !== 'StringChunk') return '';
  const raw = record.value;
  return Array.isArray(raw) ? raw.join('') : String(raw ?? '');
}

function compareValues(rowValue: unknown, operator: string, expected: unknown): boolean {
  const left = rowValue instanceof Date ? rowValue.getTime() : rowValue;
  const right = expected instanceof Date ? expected.getTime() : expected;
  if (operator.includes('!=') || operator.includes('<>')) return String(left ?? '') !== String(right ?? '');
  if (operator.includes('>=')) return String(left ?? '') >= String(right ?? '');
  if (operator.includes('<=')) return String(left ?? '') <= String(right ?? '');
  if (operator.includes('=')) return String(left ?? '') === String(right ?? '');
  if (operator.includes('>')) return String(left ?? '') > String(right ?? '');
  if (operator.includes('<')) return String(left ?? '') < String(right ?? '');
  return true;
}

function findColumnNameDeep(value: unknown): string | null {
  const direct = getColumnName(value);
  if (direct) return direct;
  if (!value || typeof value !== 'object') return null;
  const chunks = (value as { queryChunks?: unknown[] }).queryChunks;
  if (!Array.isArray(chunks)) return null;
  for (const chunk of chunks) {
    const nested = findColumnNameDeep(chunk);
    if (nested) return nested;
  }
  return null;
}

function getSqlTextDeep(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  const direct = stringifyChunk(value);
  const chunks = (value as { queryChunks?: unknown[] }).queryChunks;
  if (!Array.isArray(chunks)) return direct;
  return direct + chunks.map(getSqlTextDeep).join('');
}

function normalizeCostMonth(value: unknown): string {
  if (value instanceof Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}`;
  }
  const text = String(value ?? '');
  const match = text.match(/^(\d{4})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}` : text.slice(0, 7);
}

function evaluateCondition(condition: unknown, row: Record<string, any>): boolean {
  if (!condition || typeof condition !== 'object') return true;
  const sqlObj = condition as { queryChunks?: unknown[] };
  const chunks = sqlObj.queryChunks;
  if (!Array.isArray(chunks) || chunks.length === 0) return true;

  const sqlText = getSqlTextDeep(condition).toLowerCase();
  const paramChunk = chunks.find((chunk) => getParamValue(chunk) !== undefined);
  const expected = getParamValue(paramChunk);
  const deepColumnName = findColumnNameDeep(condition);
  if (expected !== undefined && sqlText.includes('substring') && deepColumnName === 'cost_date') {
    const operator = chunks.map(stringifyChunk).join(' ');
    return compareValues(normalizeCostMonth(row.costDate), operator, normalizeCostMonth(expected));
  }

  const nested = chunks.filter((chunk) => chunk && typeof chunk === 'object' && (chunk as { queryChunks?: unknown[] }).queryChunks);
  if (nested.length > 0) {
    const text = chunks.map(stringifyChunk).join('').toLowerCase();
    if (text.includes(' or ')) return nested.some((chunk) => evaluateCondition(chunk, row));
    return nested.every((chunk) => evaluateCondition(chunk, row));
  }

  const columnName = deepColumnName;
  if (!columnName) return true;
  if (expected === undefined) return true;
  const operator = chunks.map(stringifyChunk).join(' ');
  return compareValues(row[toRowKey(columnName)], operator, expected);
}

function isAggregateProjectionKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return normalized === 'count'
    || normalized === 'cnt'
    || normalized === 'total'
    || normalized.includes('count')
    || normalized.includes('sum')
    || normalized.includes('amount')
    || normalized.includes('avg');
}

function isAggregateProjection(projection?: Record<string, unknown>): boolean {
  if (!projection || Object.keys(projection).length === 0) return false;
  return Object.entries(projection).some(([key, value]) => {
    const ctor = value && typeof value === 'object' ? (value as Record<string, unknown>).constructor?.name : '';
    return ctor === 'SQL' || isAggregateProjectionKey(key);
  });
}

function createAggregateRow(rows: Array<Record<string, any>>, projection: Record<string, unknown>) {
  return Object.fromEntries(
    Object.keys(projection).map((key) => {
      const normalized = key.toLowerCase();
      if (normalized === 'count' || normalized === 'cnt' || normalized.includes('count')) return [key, rows.length];
      if (normalized.includes('savings')) {
        return [key, rows.reduce((sum, row) => sum + Number(row.monthlySavings ?? 0), 0)];
      }
      if (normalized.includes('sum') || normalized.includes('amount') || normalized.includes('total')) {
        return [key, rows.reduce((sum, row) => sum + Number(row.totalCost ?? row.amount ?? 0), 0)];
      }
      if (normalized.includes('avg')) {
        return [key, rows.length ? rows.reduce((sum, row) => sum + Number(row.score ?? 0), 0) / rows.length : 0];
      }
      return [key, rows[0]?.[key] ?? 0];
    }),
  );
}

function createRowsForProjection(rows: Array<Record<string, any>>, projection?: Record<string, unknown>, distinct = false) {
  if (!projection || Object.keys(projection).length === 0) {
    return rows;
  }

  if (isAggregateProjection(projection)) return [createAggregateRow(rows, projection)];

  const mapped = rows.map((row) => Object.fromEntries(
    Object.entries(projection).map(([key, value]) => {
      const columnName = getColumnName(value);
      return [key, columnName ? row[toRowKey(columnName)] : row[key]];
    }),
  ));

  if (!distinct) return mapped;

  const seen = new Set<string>();
  return mapped.filter((row) => {
    const signature = JSON.stringify(row);
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}

function createQueryBuilder(initialRows: Array<Record<string, any>> = [], projection?: Record<string, unknown>, distinct = false) {
  let rows = initialRows;
  let selectedRows = createRowsForProjection(rows, projection, distinct);
  const refresh = () => {
    selectedRows = createRowsForProjection(rows, projection, distinct);
  };
  const builder: Record<string, unknown> = {};
  const proxy = new Proxy(builder, {
    get(_target, prop) {
      if (prop === 'then') {
        return Promise.resolve(selectedRows).then.bind(Promise.resolve(selectedRows));
      }
      if (prop === 'catch') {
        return Promise.resolve(selectedRows).catch.bind(Promise.resolve(selectedRows));
      }
      if (prop === 'finally') {
        return Promise.resolve(selectedRows).finally.bind(Promise.resolve(selectedRows));
      }
      if (prop === 'from') {
        return (table: unknown) => {
          rows = demoRows[tableName(table)] ?? [];
          refresh();
          return proxy;
        };
      }
      if (prop === 'where') {
        return (condition: unknown) => {
          rows = rows.filter((row) => evaluateCondition(condition, row));
          refresh();
          return proxy;
        };
      }
      if (prop === 'returning') {
        return () => Promise.resolve([{ id: 'local-dev-id' }]);
      }
      if (prop === 'limit') {
        return (count: number) => {
          selectedRows = selectedRows.slice(0, count);
          return proxy;
        };
      }
      if (prop === 'offset') {
        return (count: number) => {
          selectedRows = selectedRows.slice(count);
          return proxy;
        };
      }
      return () => proxy;
    },
  });

  return proxy;
}

function projectMutationRows(rows: Array<Record<string, any>>, projection?: Record<string, unknown>) {
  if (!projection || Object.keys(projection).length === 0) return rows;
  return rows.map((row) => Object.fromEntries(
    Object.entries(projection).map(([key, value]) => {
      const columnName = getColumnName(value);
      return [key, columnName ? row[toRowKey(columnName)] : row[key]];
    }),
  ));
}

function createMutationBuilder(type: 'insert' | 'update' | 'delete', table: unknown) {
  const name = tableName(table);
  if (name && !demoRows[name]) demoRows[name] = [];
  let affectedRows: Array<Record<string, any>> = [];
  let pendingUpdate: Record<string, any> = {};
  const builder: Record<string, unknown> = {};
  const proxy = new Proxy(builder, {
    get(_target, prop) {
      if (prop === 'then') {
        return Promise.resolve(affectedRows).then.bind(Promise.resolve(affectedRows));
      }
      if (prop === 'catch') {
        return Promise.resolve(affectedRows).catch.bind(Promise.resolve(affectedRows));
      }
      if (prop === 'finally') {
        return Promise.resolve(affectedRows).finally.bind(Promise.resolve(affectedRows));
      }
      if (prop === 'values') {
        return (input: Record<string, any> | Array<Record<string, any>>) => {
          const items = Array.isArray(input) ? input : [input];
          affectedRows = items.map((item) => ({
            id: item.id ?? randomUUID(),
            ...item,
            createdAt: item.createdAt ?? new Date(),
            updatedAt: item.updatedAt ?? new Date(),
          }));
          if (name) demoRows[name].push(...affectedRows);
          return proxy;
        };
      }
      if (prop === 'set') {
        return (input: Record<string, any>) => {
          pendingUpdate = input;
          return proxy;
        };
      }
      if (prop === 'where') {
        return (condition: unknown) => {
          if (!name) return proxy;
          const currentRows = demoRows[name];
          const matchedRows = currentRows.filter((row) => evaluateCondition(condition, row));
          if (type === 'update') {
            for (const row of matchedRows) {
              Object.assign(row, pendingUpdate, { updatedAt: new Date() });
            }
            affectedRows = matchedRows;
          } else if (type === 'delete') {
            demoRows[name] = currentRows.filter((row) => !evaluateCondition(condition, row));
            affectedRows = matchedRows;
          }
          return proxy;
        };
      }
      if (prop === 'returning') {
        return (projection?: Record<string, unknown>) => Promise.resolve(projectMutationRows(affectedRows, projection));
      }
      return () => proxy;
    },
  });
  return proxy;
}

function createMockDb() {
  return {
    select: (projection?: Record<string, unknown>) => createQueryBuilder([], projection),
    selectDistinct: (projection?: Record<string, unknown>) => createQueryBuilder([], projection, true),
    insert: (table: unknown) => createMutationBuilder('insert', table),
    update: (table: unknown) => createMutationBuilder('update', table),
    delete: (table: unknown) => createMutationBuilder('delete', table),
  };
}

function createLocalDb() {
  const databaseUrl = process.env.SUDA_DATABASE_URL;
  if (!databaseUrl) {
    console.warn('[local-dev] SUDA_DATABASE_URL is empty, using in-memory mock data.');
    return createMockDb();
  }

  console.log('[local-dev] Using local PostgreSQL database.');
  const client = postgres(databaseUrl, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 5,
  });

  return drizzle(client, { schema });
}

class LocalDevCapabilityService {
  load() {
    return {
      call: async () => ({ success: false, localDev: true }),
      callStream: async function* () {
        yield { content: '', summary: '' };
      },
    };
  }
}

class LocalDevFileService {}

@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE_DATABASE,
      useFactory: createLocalDb,
    },
    {
      provide: CapabilityService,
      useClass: LocalDevCapabilityService,
    },
    {
      provide: FileService,
      useClass: LocalDevFileService,
    },
  ],
  exports: [DRIZZLE_DATABASE, CapabilityService, FileService],
})
export class LocalDevPlatformModule {}
