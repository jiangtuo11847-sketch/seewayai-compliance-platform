import { IsArray, IsIn, IsISO8601, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PagedProjectQueryDto } from '@server/common/dto/base.dto';

export class ProjectListQueryDto extends PagedProjectQueryDto {
  @IsOptional()
  @IsIn(['planning', 'active', 'suspended', 'completed'])
  status?: string;
}

export class ProjectIdParamDto {
  @IsUUID()
  id!: string;
}

export class FinanceNodeParamDto extends ProjectIdParamDto {
  @IsUUID()
  financeId!: string;
}

export class ProjectMemberDto {
  @IsString()
  userId!: string;

  @IsIn(['viewer', 'maintainer'])
  role!: 'viewer' | 'maintainer';
}

export class UpdateProjectMembersDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectMemberDto)
  members!: ProjectMemberDto[];
}

export class CreateProjectDto {
  @IsString()
  projectCode!: string;

  @IsString()
  projectName!: string;

  @IsOptional()
  @IsIn(['planning', 'active', 'suspended', 'completed'])
  status?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;

  @IsOptional()
  @IsString()
  owner?: string;
}

export class UpdateProjectDto {
  @IsOptional()
  @IsString()
  projectCode?: string;

  @IsOptional()
  @IsString()
  projectName?: string;

  @IsOptional()
  @IsIn(['planning', 'active', 'suspended', 'completed'])
  status?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;

  @IsOptional()
  @IsString()
  remark?: string;

  @IsOptional()
  @IsString()
  owner?: string;
}
