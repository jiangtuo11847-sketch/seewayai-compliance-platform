import { Injectable, Logger } from '@nestjs/common';
import { Automation, BindTrigger } from '@lark-apaas/fullstack-nestjs-core';
import { CloudCostService } from './cloud-cost.service';

@Automation()
export class CloudCostAutomationService {
  private readonly logger = new Logger(CloudCostAutomationService.name);

  constructor(private readonly cloudCostService: CloudCostService) {}

  @BindTrigger('cloud_cost_bill_sync')
  async syncBillsFromStorage() {
    this.logger.log('开始从对象存储同步账单数据');

    try {
      const result = await this.cloudCostService.syncBillsFromStorage();
      this.logger.log(`账单同步完成: ${JSON.stringify(result)}`);
    } catch (error) {
      this.logger.error(
        `账单同步失败: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }
}
