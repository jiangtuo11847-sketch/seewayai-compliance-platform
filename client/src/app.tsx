import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import Layout from './components/Layout';
import NotFound from './pages/NotFound/NotFound';

import HealthDashboardPage from './pages/HealthDashboard/HealthDashboardPage';
import ProjectManagementPage from './pages/ProjectManagement/ProjectManagementPage';
import ComplianceAssetPage from './pages/ComplianceAsset/ComplianceAssetPage';
import CloudCostPage from './pages/CloudCost/CloudCostPage';
import CostBillDetailPage from './pages/CloudCost/CostBillDetailPage';
import OperationPage from './pages/Operation/OperationPage';
import SettingsPage from './pages/Settings/SettingsPage';
import { firstAccessibleModule, useAuth } from '@/lib/auth';
import { APP_MODULES, type AppModuleKey } from '@/lib/modules';

const modulePathMap = Object.fromEntries(APP_MODULES.map((item) => [item.key, item.path])) as Record<AppModuleKey, string>;

const RequireModule = ({ moduleKey, children }: { moduleKey: AppModuleKey; children: React.ReactNode }) => {
  const { currentUser, canAccessModule } = useAuth();
  if (!canAccessModule(moduleKey)) {
    const fallbackModule = firstAccessibleModule(currentUser);
    return <Navigate to={modulePathMap[fallbackModule]} replace />;
  }
  return <>{children}</>;
};

const RequireSettings = ({ children }: { children: React.ReactNode }) => {
  const { canManageSettings } = useAuth();
  return canManageSettings() ? <>{children}</> : <Navigate to="/" replace />;
};

const RoutesComponent = () => {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<RequireModule moduleKey="dashboard"><HealthDashboardPage /></RequireModule>} />
        <Route path="projects" element={<RequireModule moduleKey="projects"><ProjectManagementPage /></RequireModule>} />
        <Route path="compliance-assets" element={<RequireModule moduleKey="assets"><ComplianceAssetPage /></RequireModule>} />
        <Route path="cloud-cost" element={<RequireModule moduleKey="cloudCost"><CloudCostPage /></RequireModule>} />
        <Route path="cloud-cost/bill" element={<RequireModule moduleKey="cloudCost"><CostBillDetailPage /></RequireModule>} />
        <Route path="cloud-cost/config" element={<Navigate to="/settings?tab=cost" replace />} />
        <Route path="operation" element={<RequireModule moduleKey="operation"><OperationPage /></RequireModule>} />
        <Route path="settings" element={<RequireSettings><SettingsPage /></RequireSettings>} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default RoutesComponent;
