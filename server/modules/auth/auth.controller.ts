import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CanRole, NeedLogin } from './rbac.decorators';
import { AuthService } from './auth.service';
import type { RequestWithUserContext } from '@server/common/types/request-context';
import { CreateRoleDto, CreateUserDto, LoginDto, SetUserRolesDto, UpdateUserDto } from './dto/auth.dto';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.login(dto);
    response.cookie(this.authService.sessionCookieName, result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: this.authService.getSessionMaxAgeSeconds() * 1000,
    });
    return result.user;
  }

  @Post('logout')
  async logout(@Res({ passthrough: true }) response: Response) {
    response.clearCookie(this.authService.sessionCookieName, { path: '/' });
    return { ok: true };
  }

  @NeedLogin()
  @Get('me')
  async me(@Req() req: RequestWithUserContext) {
    return this.authService.getCurrentUser(req.userContext.userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Get('roles')
  async roles() {
    return this.authService.listRoles();
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('roles')
  async createRole(@Body() dto: CreateRoleDto) {
    return this.authService.createRole(dto);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Get('users')
  async users() {
    return this.authService.listUsers();
  }

  @NeedLogin()
  @Get('users/search')
  async searchUsers() {
    return this.authService.listUsers();
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('users')
  async createUser(@Body() dto: CreateUserDto) {
    return this.authService.createUser(dto);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Patch('users/:id')
  async updateUser(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.authService.updateUser(id, dto);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put('users/:id/roles')
  async setUserRoles(@Param('id') id: string, @Body() dto: SetUserRolesDto) {
    return this.authService.setUserRoles(id, dto);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Delete('users/:id')
  async deleteUser(@Param('id') id: string) {
    return this.authService.deleteUser(id);
  }
}
