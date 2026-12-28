"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRequireAuth = createRequireAuth;
function createRequireAuth(authAdmin) {
    return async function requireAuth(req, res, next) {
        const header = req.headers.authorization;
        if (!header || !header.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Token no proporcionado' });
        }
        const token = header.slice('Bearer '.length).trim();
        if (!token) {
            return res.status(401).json({ error: 'Token no proporcionado' });
        }
        try {
            const decoded = await authAdmin.verifyIdToken(token, true);
            req.user = {
                uid: decoded.uid,
                email: typeof decoded.email === 'string' ? decoded.email : undefined,
                name: typeof decoded.name === 'string' ? decoded.name : undefined,
                isAdmin: decoded.admin === true,
            };
            return next();
        }
        catch {
            return res.status(401).json({ error: 'Token inválido o expirado' });
        }
    };
}
