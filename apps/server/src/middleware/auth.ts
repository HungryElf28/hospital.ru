import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserProfile, UserRole } from '@hospital/shared';

export const JWT_SECRET = process.env.JWT_SECRET || 'hospital-mvp-dev-secret-2026';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

export function signAuthToken(user: UserProfile): string {
  const payload: AuthTokenPayload = { sub: user.id, role: user.role };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function createAuthMiddleware(getUserById: (id: string) => UserProfile | undefined) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
    const rawToken = header?.startsWith('Bearer ') ? header.slice(7) : queryToken;

    if (!rawToken) {
      return res.status(401).json({ error: 'Требуется авторизация' });
    }

    try {
      const decoded = jwt.verify(rawToken, JWT_SECRET) as AuthTokenPayload;
      const user = getUserById(decoded.sub);
      if (!user) {
        return res.status(401).json({ error: 'Пользователь не найден' });
      }
      req.user = user;
      return next();
    } catch {
      return res.status(401).json({ error: 'Недействительный токен' });
    }
  };
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Недостаточно прав для этого действия' });
    }
    return next();
  };
}
