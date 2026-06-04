import { Module } from '@nestjs/common';
import { RegulationController } from './regulation.controller';
import { RegulationService } from './regulation.service';
import { RegulationAutomation } from './regulation.automation';

@Module({
  controllers: [RegulationController],
  providers: [RegulationService, RegulationAutomation],
})
export class RegulationModule {}
