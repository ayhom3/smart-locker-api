import { Request, Response, NextFunction } from 'express';
import { Role } from './types';
import { emitLog } from './logger';

// Extend Express's built-in Request interface so TypeScript knows req.role exists
declare global {
  namespace Express {
    interface Request {
      role?: Role;
    }
  }
}

// 1. Parse the Authorization header into a Role
export function extractRole(authHeader?: string): Role {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return 'GUEST';
  }

  const token = authHeader.slice('Bearer '.length).trim();

  if (token === 'courier_demo_token') return 'COURIER';
  if (token === 'customer_demo_token') return 'CUSTOMER';

  return 'GUEST';
}

// 2. Middleware factory: guards a route so only allowedRoles can proceed
export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    const role = extractRole(authHeader);
    req.role = role;

    // Case A: Missing or unrecognized Bearer token -> 401 Unauthorized
    if (role === 'GUEST') {
      emitLog({
        method: req.method,
        route: req.originalUrl,
        step: 'AUTH',
        message: 'Rejected: Missing or invalid Bearer token (401 Unauthorized)',
        statusCode: 401,
      });

      res.status(401).json({
        error: 'Unauthorized: Missing or invalid Bearer token',
        hint: 'Send Authorization: Bearer courier_demo_token or customer_demo_token',
      });
      return;
    }

    // Case B: Valid token, but wrong role for this endpoint -> 403 Forbidden
    if (!allowedRoles.includes(role)) {
      emitLog({
        method: req.method,
        route: req.originalUrl,
        step: 'AUTH',
        message: `RBAC Blocked: Role ${role} is not allowed (requires ${allowedRoles.join(' or ')}) -> 403 Forbidden`,
        statusCode: 403,
      });

      res.status(403).json({
        error: `Forbidden: Role '${role}' cannot access this endpoint`,
        required_roles: allowedRoles,
      });
      return;
    }

    // Case C: Authorized -> attach role and pass control to the route handler
    emitLog({
      method: req.method,
      route: req.originalUrl,
      step: 'AUTH',
      message: `RBAC Passed: Authenticated as ${role}`,
    });

    next();
  };
}