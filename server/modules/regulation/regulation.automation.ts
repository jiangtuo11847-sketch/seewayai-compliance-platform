import { Logger } from '@nestjs/common';
import { Automation, BindTrigger } from '@lark-apaas/fullstack-nestjs-core';
import { RegulationService } from './regulation.service';

@Automation()
export class RegulationAutomation {
  private readonly logger = new Logger(RegulationAutomation.name);

  constructor(private readonly regulationService: RegulationService) {}

  @BindTrigger('daily_regulation_search')
  async dailyRegulationSearch() {
    this.logger.log('Starting daily regulation search automation');
    try {
      const result = await this.regulationService.searchAndSaveRegulations();
      this.logger.log(`Daily regulation search completed, saved: ${result.saved}`);
    } catch (err) {
      this.logger.error(`Daily regulation search failed: ${(err as Error).message}`);
    }
  }
}
