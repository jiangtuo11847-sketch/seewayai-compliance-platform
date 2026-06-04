import { Module } from '@nestjs/common';
import { CloudCostController } from './cloud-cost.controller';
import { CloudCostService } from './cloud-cost.service';
import { CloudCostAutomationService } from './cloud-cost.automation';
import { CloudApiService } from './cloud-api.service';

@Module({
  controllers: [CloudCostController],
  providers: [CloudCostService, CloudCostAutomationService, CloudApiService],
  exports: [CloudCostService],
})
export class CloudCostModule {}
