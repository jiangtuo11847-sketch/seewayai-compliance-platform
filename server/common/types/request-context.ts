import type { Request } from 'express';

export type RequestWithUserContext = Request & {
  userContext: {
    userId: string;
  };
  currentUser?: {
    id: string;
    username: string;
    displayName: string;
    email?: string | null;
    status: string;
    roles: Array<{ roleKey: string; roleName: string; scopeType: string; scopeId?: string | null }>;
  };
};
