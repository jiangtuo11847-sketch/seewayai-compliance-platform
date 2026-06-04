import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import './local-dev';

import RoutesComponent from './app.tsx';
import './index.css';
import { createPortal } from 'react-dom';
import { Toaster } from '@client/src/components/ui/sonner';
import { AuthProvider } from '@/lib/auth';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const CLIENT_BASE_PATH = process.env.CLIENT_BASE_PATH || '/';
const isDevelopment = process.env.NODE_ENV !== 'production';
const queryClient = new QueryClient();

const MainApp = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={CLIENT_BASE_PATH}>
        <AuthProvider>
          <ErrorBoundary
            fallbackRender={({ error, resetErrorBoundary }) => (
              <div className="min-h-screen bg-background p-6 text-foreground">
                <div className="mx-auto max-w-3xl rounded-md border border-destructive/30 bg-card p-4">
                  <h1 className="text-base font-semibold text-destructive">前端渲染失败</h1>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {isDevelopment ? '本地开发错误详情：' : '请刷新页面或联系管理员。'}
                  </p>
                  {isDevelopment && (
                    <pre className="mt-3 max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">
                      {(error as Error)?.stack || (error as Error)?.message || String(error)}
                    </pre>
                  )}
                  <button
                    type="button"
                    className="mt-4 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground"
                    onClick={resetErrorBoundary}
                  >
                    重试
                  </button>
                </div>
              </div>
            )}
          >
            <RoutesComponent />
            {createPortal(<Toaster />, document.body)}
          </ErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

createRoot(document.getElementById('root')!).render(<MainApp />);
