import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Admin } from '../models/Admin.js';

export const ADMIN_COOKIE_NAME = 'stu_survey_admin_token';

export function signAdminToken(admin) {
  return jwt.sign(
    { sub: String(admin._id), role: admin.role, email: admin.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function extractAdminToken(req) {
  if (req.cookies && req.cookies[ADMIN_COOKIE_NAME]) {
    return req.cookies[ADMIN_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAdmin(req, res, next) {
  try {
    const token = extractAdminToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Administrator authentication required.' });
    }
    const decoded = jwt.verify(token, env.jwtSecret);
    const admin = await Admin.findById(decoded.sub).select('-passwordHash');
    if (!admin || !admin.isActive) {
      return res.status(401).json({ error: 'Administrator session is invalid or inactive.' });
    }
    req.admin = admin;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired administrator token.' });
  }
}

export function requireSuperAdmin(req, res, next) {
  if (!req.admin || req.admin.role !== 'superadmin') {
    return res.status(403).json({ error: 'Superadmin privileges required.' });
  }
  next();
}
