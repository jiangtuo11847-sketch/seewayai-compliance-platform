import { Link, useLocation, Outlet } from 'react-router-dom';
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
} from '@/components/ui/breadcrumb';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth, useCurrentUserProfile } from '@/lib/auth';
import { ProjectFilterProvider, useProjectFilter } from '@/hooks/useProjectFilter';
import { LogOut } from 'lucide-react';
import { APP_MODULES, SETTINGS_NAV_ITEM } from '@/lib/modules';

const ProjectSelector = () => {
  const { selectedProjectId, userProjects, isGlobalViewer, setSelectedProjectId } = useProjectFilter();

  if (userProjects.length === 0) return null;

  return (
    <Select
      value={selectedProjectId ?? 'all'}
      onValueChange={(v) => setSelectedProjectId(v === 'all' ? null : v)}
    >
      <SelectTrigger className="w-[220px] h-9 text-sm bg-muted/50 border-border/50 hover:bg-muted transition-colors">
        <SelectValue placeholder="全部项目" />
      </SelectTrigger>
      <SelectContent>
        {isGlobalViewer && (
          <SelectItem value="all">全部项目（总览）</SelectItem>
        )}
        {userProjects.map((p) => (
          <SelectItem key={p.projectId} value={p.projectId}>
            {p.projectName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

const LayoutContent = () => {
  const { pathname } = useLocation();
  const userInfo = useCurrentUserProfile();
  const { logout, canAccessModule, canManageSettings } = useAuth();
  const navItems = [
    ...APP_MODULES.filter((item) => canAccessModule(item.key)),
    ...(canManageSettings() ? [SETTINGS_NAV_ITEM] : []),
  ];

  const activeItem = navItems.find(
    (item) => item.path === pathname || (item.path !== '/' && pathname.startsWith(item.path))
  );
  const activeTitle = activeItem?.title ?? '管理驾驶舱';

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <Link to="/" className="flex flex-col items-start gap-1 px-3 py-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-sidebar-foreground/70">SEAWAY.AI</span>
            <span className="text-sm font-semibold leading-tight text-sidebar-foreground">四维图新合规项目管理平台</span>
          </Link>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {navItems.map((item) => {
                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        asChild
                        isActive={
                          item.path === '/'
                            ? pathname === '/'
                            : pathname === item.path || pathname.startsWith(item.path + '/')
                        }
                        tooltip={item.label}
                      >
                        <Link to={item.path}>
                          <item.icon className="size-4" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" className="flex items-center gap-3">
                <div className="flex size-8 items-center justify-center rounded-full bg-sidebar-accent text-sidebar-accent-foreground">
                  {userInfo?.avatar ? (
                    <img
                      src={userInfo.avatar}
                      alt=""
                      className="size-8 rounded-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-medium">
                      {userInfo?.name ? userInfo.name.charAt(0) : '?'}
                    </span>
                  )}
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="truncate font-medium">
                    {userInfo?.name || '加载中...'}
                  </span>
                  <span className="truncate text-xs text-sidebar-foreground/60">
                    {userInfo?.user_id ? '已登录' : ''}
                  </span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={async () => {
                  await logout();
                }}
                tooltip="退出登录"
                className="text-sidebar-foreground/60"
              >
                <LogOut className="size-4" />
                <span className="group-data-[collapsible=icon]:hidden">退出登录</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="flex items-center gap-3 px-5 py-3 border-b border-border/60 bg-background/95 backdrop-blur-sm sticky top-0 z-10">
          <SidebarTrigger className="-ml-1" />
          <Breadcrumb className="self-center">
            <BreadcrumbList>
              <BreadcrumbItem className="text-foreground font-semibold tracking-tight">
                {activeTitle}
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="ml-auto flex items-center gap-3">
            <ProjectSelector />
          </div>
        </header>
        <div className="flex-1 overflow-auto">
          <Outlet />
        </div>
      </main>
    </>
  );
};

const Layout = () => {
  return (
    <SidebarProvider>
      <ProjectFilterProvider>
        <LayoutContent />
      </ProjectFilterProvider>
    </SidebarProvider>
  );
};

export default Layout;
