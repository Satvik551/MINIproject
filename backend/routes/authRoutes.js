const express = require('express');
const bcrypt = require('bcryptjs');
const { User, Faculty, Student } = require('../models');
const { authenticate, signToken } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: String(email).trim().toLowerCase() }).select(
      '+passwordHash'
    );

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const matches = await bcrypt.compare(String(password), user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    let profile = null;
    if (user.facultyRef) {
      profile = await Faculty.findById(user.facultyRef).lean();
    } else if (user.studentRef) {
      profile = await Student.findById(user.studentRef).lean();
    }

    const token = signToken(user);
    return res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        profile
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/me', authenticate, async (req, res) => {
  return res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      department: req.user.department,
      faculty: req.faculty || null
    }
  });
});

module.exports = router;
