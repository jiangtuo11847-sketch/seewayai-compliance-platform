import {
  Activity,
  Cloud,
  FolderKanban,
  MonitorCog,
  Settings2,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

export type AppModuleKey = 'dashboard' | 'projects' | 'assets' | 'cloudCost' | 'operation';

export interface AppModuleDefinition {
  key: AppModuleKey;
  path: string;
  label: string;
  title: string;
  icon: LucideIcon;
}

export const APP_MODULES: AppModuleDefinition[] = [
  { key: 'dashboard', path: '/', label: '管理驾驶舱', icon: Activity, title: '管理驾驶舱' },
  { key: 'projects', path: '/projects', label: '财务管理', icon: FolderKanban, title: '财务管理' },
  { key: 'assets', path: '/compliance-assets', label: '资产管理', icon: ShieldCheck, title: '资产管理' },
  { key: 'cloudCost', path: '/cloud-cost', label: '云成本管理', icon: Cloud, title: '云成本管理' },
  { key: 'operation', path: '/operation', label: '运维管理', icon: MonitorCog, title: '运维管理' },
];

export const SETTINGS_NAV_ITEM = {
  path: '/settings',
  label: '设置',
  icon: Settings2,
  title: '设置',
};

export const APP_MODULE_LABELS: Record<AppModuleKey, string> = APP_MODULES.reduce(
  (acc, item) => ({ ...acc, [item.key]: item.label }),
  {} as Record<AppModuleKey, string>,
);

export const APP_MODULE_KEYS = APP_MODULES.map((item) => item.key);
