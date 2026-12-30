import { Admin } from '../models/Admin.js';
import { ADMIN_COOKIE_NAME, signAdminToken } from '../middleware/auth.js';

export async function loginAdmin(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const admin = await Admin.findOne({ email }).select('+passwordHash');
    if (!admin || !admin.isActive) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const matches = await admin.verifyPassword(password);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    admin.lastLoginAt = new Date();
    await admin.save();

    const token = signAdminToken(admin);
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      maxAge: 12 * 60 * 60 * 1000,
    });

    return res.json({
      token,
      admin: {
        _id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        lastLoginAt: admin.lastLoginAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logoutAdmin(_req, res) {
  res.clearCookie(ADMIN_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
  });
  return res.json({ ok: true });
}

export async function getCurrentAdmin(req, res) {
  return res.json({
    admin: {
      _id: req.admin._id,
      name: req.admin.name,
      email: req.admin.email,
      role: req.admin.role,
      lastLoginAt: req.admin.lastLoginAt,
    },
  });
}

export async function changeAdminPassword(req, res, next) {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (!currentPassword || newPassword.length < 8) {
      return res
        .status(400)
        .json({ error: 'Current password and a new password (min 8 characters) are required.' });
    }

    const admin = await Admin.findById(req.admin._id).select('+passwordHash');
    if (!admin) {
      return res.status(404).json({ error: 'Administrator account not found.' });
    }

    const valid = await admin.verifyPassword(currentPassword);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    admin.passwordHash = await Admin.hashPassword(newPassword);
    await admin.save();

    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
}
