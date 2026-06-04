import 'dotenv/config';
import { APP_FILTER } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { PlatformModule } from '@lark-apaas/fullstack-nestjs-core';

import { GlobalExceptionFilter } from './common/filters/exception.filter';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ProjectModule } from './modules/project/project.module';
import { ComplianceModule } from './modules/compliance/compliance.module';
import { AssetModule } from './modules/asset/asset.module';
import { CloudCostModule } from './modules/cloud-cost/cloud-cost.module';
import { PlatformOpsModule } from './modules/platform/platform.module';
import { RegulationModule } from './modules/regulation/regulation.module';
import { IndustryDynamicModule } from './modules/industry-dynamic/industry-dynamic.module';
import { ViewModule } from './modules/view/view.module';
import { LocalDevPlatformModule } from './common/local-dev-platform.module';
import { AuthModule } from './modules/auth/auth.module';

const hasDatabaseUrl = Boolean(process.env.SUDA_DATABASE_URL);
const useLocalPlatform =
  process.env.LOCAL_DEV_PLATFORM === '1' ||
  (process.env.NODE_ENV === 'development' && process.env.LOCAL_DEV_PLATFORM !== '0');

@Module({
  imports: [
    // 本地开发使用真实数据库 + 本地平台能力，避免飞书平台认证链路阻塞启动。
    useLocalPlatform ? LocalDevPlatformModule : hasDatabaseUrl ? PlatformModule.forRoot() : LocalDevPlatformModule,
    AuthModule,
    // ====== @route-section: business-modules START ======
    DashboardModule,
    ProjectModule,
    ComplianceModule,
    AssetModule,
    CloudCostModule,
    PlatformOpsModule,
    RegulationModule,
    IndustryDynamicModule,
    // ====== @route-section: business-modules END ======

    // ⚠️ @route-order: last
    // ViewModule is the fallback route module, must be registered last.
    ViewModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
