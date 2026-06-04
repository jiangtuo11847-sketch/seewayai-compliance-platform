declare global {
  interface Window {
    _IS_Spark_RUNTIME?: boolean;
    appId?: string;
    _appInfo?: {
      name?: string;
      avatar?: string;
      description?: string;
    };
    _userInfo?: {
      user_id?: string;
      lark_user_id?: string;
      name?: string;
      avatar?: string;
      userName?: string;
      userAvatar?: string;
      email?: string;
    };
    __platform_data__?: Record<string, unknown>;
  }
}

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost');

if (isLocalHost) {
  window._IS_Spark_RUNTIME = false;
  window.appId = window.appId || 'local-dev';
  window._appInfo = window._appInfo || {
    name: '四维图新合规项目管理平台',
    description: '本地开发环境',
  };
  window._userInfo = window._userInfo || {
    user_id: 'local-admin',
    lark_user_id: 'local-admin',
    name: '本地管理员',
    userName: '本地管理员',
    email: 'local-admin@example.com',
  };
  (window as Window & { __platform__: Record<string, unknown> }).__platform__ = {
    ...(window.__platform__ || {}),
    appId: 'local-dev',
    showBadge: false,
  };
  window.__platform_data__ = (window as Window & { __platform__: Record<string, unknown> }).__platform__;
}

export {};
