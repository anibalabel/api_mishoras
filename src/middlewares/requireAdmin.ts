import type { Response, NextFunction } from 'express';
import type { AuthRequest } from './requireAuth';

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'No autenticado' });
  }
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Acceso restringido a administradores' });
  }
  return next();
}
