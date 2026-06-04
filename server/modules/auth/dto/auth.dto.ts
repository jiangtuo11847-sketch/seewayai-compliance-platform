import { IsArray, IsEmail, IsIn, IsOptional, IsString, IsUUID, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class LoginDto {
  @IsString()
  username!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}

export class CreateUserDto {
  @IsString()
  username!: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @IsString()
  displayName!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roles?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modulePermissions?: string[];
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsIn(['active', 'disabled'])
  status?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modulePermissions?: string[];
}

export class CreateRoleDto {
  @IsString()
  roleKey!: string;

  @IsString()
  roleName!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UserRoleAssignmentDto {
  @IsString()
  roleKey!: string;

  @IsOptional()
  @IsIn(['global', 'project'])
  scopeType?: 'global' | 'project';

  @IsOptional()
  @IsUUID()
  scopeId?: string;
}

export class SetUserRolesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UserRoleAssignmentDto)
  roles!: UserRoleAssignmentDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modulePermissions?: string[];
}
