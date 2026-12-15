const jwt = require('jsonwebtoken');
const { User, Faculty } = require('../models');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'roomsync_dev_jwt_secret_change_in_production';
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role
    },
    getJwtSecret(),
    { expiresIn: '24h' }
  );
}

/**
 * Authenticates Bearer JWT tokens and attaches req.user and req.faculty (if applicable).
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication token required.' });
    }

    const token = authHeader.slice(7).trim();
    const payload = jwt.verify(token, getJwtSecret());

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid or inactive user account.' });
    }

    req.user = user;
    if (user.facultyRef) {
      req.faculty = await Faculty.findById(user.facultyRef);
    }
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

/**
 * Optional auth middleware so public availability checks can still detect HOD role when signed in.
 */
async function optionalAuthenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next();
    }
    const token = authHeader.slice(7).trim();
    const payload = jwt.verify(token, getJwtSecret());
    const user = await User.findById(payload.sub);
    if (user && user.isActive) {
      req.user = user;
      if (user.facultyRef) {
        req.faculty = await Faculty.findById(user.facultyRef);
      }
    }
  } catch {
    // Ignore invalid optional token
  }
  return next();
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires role: ${roles.join(' or ')}` });
    }
    return next();
  };
}

module.exports = {
  signToken,
  authenticate,
  optionalAuthenticate,
  requireRoles
};
