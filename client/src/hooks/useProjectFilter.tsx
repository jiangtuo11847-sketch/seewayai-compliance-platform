import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { useCurrentUserProfile } from '@/lib/auth';
import { axiosForBackend } from '@/lib/api-client';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { useAuth } from '@/lib/auth';
import type { UserProjectPermission } from '@shared/api.interface';

interface ProjectFilterState {
  selectedProjectId: string | null;
  selectedProject: UserProjectPermission | null;
  userProjects: UserProjectPermission[];
  isGlobalViewer: boolean;
  loading: boolean;
  setSelectedProjectId: (id: string | null) => void;
  refresh: () => void;
}

const ProjectFilterContext = createContext<ProjectFilterState>({
  selectedProjectId: null,
  selectedProject: null,
  userProjects: [],
  isGlobalViewer: false,
  loading: true,
  setSelectedProjectId: () => {},
  refresh: () => {},
});

export const useProjectFilter = () => useContext(ProjectFilterContext);

async function fetchUserProjects(): Promise<UserProjectPermission[]> {
  try {
    const res = await axiosForBackend({
      url: '/api/projects/user-projects/mine',
      method: 'GET',
    });
    return res.data ?? [];
  } catch {
    return [];
  }
}

export const ProjectFilterProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [userProjects, setUserProjects] = useState<UserProjectPermission[]>([]);
  const [selectedProjectId, setSelectedProjectIdState] = useState<string | null>(null);
  const [isGlobalViewer, setIsGlobalViewer] = useState(false);
  const [loading, setLoading] = useState(true);
  const userInfo = useCurrentUserProfile();
  const { currentUser, isLoading: authLoading } = useAuth();

  const loadProjects = useCallback(async () => {
    if (!userInfo?.user_id) return;
    setLoading(true);
    try {
      const projects = await fetchUserProjects();
      setUserProjects(projects);
      const hasGlobalRole =
        !authLoading &&
        Boolean(currentUser?.roles.some((role) => role.scopeType === 'global' && ['maintainer', 'admin'].includes(role.roleKey)));
      setIsGlobalViewer(hasGlobalRole);
      setSelectedProjectIdState((current) => {
        if (!current) return current;
        return projects.some((project) => project.projectId === current) ? current : null;
      });
    } catch (err) {
      logger.error('加载项目权限失败', err);
    } finally {
      setLoading(false);
    }
  }, [userInfo?.user_id, currentUser?.roles, authLoading]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const setSelectedProjectId = useCallback((id: string | null) => {
    setSelectedProjectIdState(id);
  }, []);

  const selectedProject = userProjects.find((p) => p.projectId === selectedProjectId) ?? null;

  return (
    <ProjectFilterContext.Provider
      value={{
        selectedProjectId,
        selectedProject,
        userProjects,
        isGlobalViewer,
        loading,
        setSelectedProjectId,
        refresh: loadProjects,
      }}
    >
      {children}
    </ProjectFilterContext.Provider>
  );
};
