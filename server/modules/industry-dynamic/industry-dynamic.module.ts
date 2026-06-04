import { Module } from '@nestjs/common';
import { IndustryDynamicController } from './industry-dynamic.controller';
import { IndustryDynamicService } from './industry-dynamic.service';

@Module({
  controllers: [IndustryDynamicController],
  providers: [IndustryDynamicService],
})
export class IndustryDynamicModule {}
