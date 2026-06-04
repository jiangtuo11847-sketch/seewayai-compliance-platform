import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { DateRangeProjectQueryDto, PagedProjectQueryDto, ProjectScopedQueryDto } from '@server/common/dto/base.dto';

export class PlatformHealthQueryDto extends DateRangeProjectQueryDto {}

export class SlaTrendQueryDto extends DateRangeProjectQueryDto {
  @IsOptional()
  @IsIn(['week', 'month', 'year'])
  granularity: 'week' | 'month' | 'year' = 'month';
}

export class ContractCertificateQueryDto extends PagedProjectQueryDto {
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  status?: string;
}

export class ResourceAlertsQueryDto extends ProjectScopedQueryDto {}

export class DataSourceConfigQueryDto {
  @IsString()
  module!: string;

  @IsOptional()
  @IsString()
  ruleType?: string;

  @IsOptional()
  @IsUUID()
  projectId?: string;
}

export class PlatformIdParamDto {
  @IsUUID()
  id!: string;
}

export class DataSourceSyncDto {
  @IsUUID()
  ruleId!: string;

  @IsIn(['health', 'compliance', 'alert'])
  module!: 'health' | 'compliance' | 'alert';
}

export class RuleIdBodyDto {
  @IsUUID()
  ruleId!: string;
}
