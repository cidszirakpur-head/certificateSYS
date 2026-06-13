const bcrypt = require('bcryptjs');
const db = require('../config/db');

// Show login page
const showLogin = (req, res) => {
  if (req.session.branchId) return res.redirect('/dashboard');
  res.render('login', { error: null, success: null });
};

// Handle login
const login = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.render('login', { error: 'Please enter email and password.', success: null });
  }
  try {
    const [rows] = await db.execute('SELECT * FROM branches WHERE email = ?', [email]);
    if (rows.length === 0) {
      return res.render('login', { error: 'Invalid email or password.', success: null });
    }
    const branch = rows[0];
    const match = await bcrypt.compare(password, branch.password);
    if (!match) {
      return res.render('login', { error: 'Invalid email or password.', success: null });
    }
    req.session.branchId = branch.id;
    req.session.branchData = {
      id: branch.id,
      branch_name: branch.branch_name,
      director_name: branch.director_name,
      phone: branch.phone,
      email: branch.email
    };
    res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    res.render('login', { error: 'Server error. Please try again.', success: null });
  }
};

// Show register page
const showRegister = (req, res) => {
  if (req.session.branchId) return res.redirect('/dashboard');
  res.render('register', { error: null, success: null });
};

// Handle registration
const register = async (req, res) => {
  const { branch_name, director_name, phone, email, password, confirm_password } = req.body;

  if (!branch_name || !director_name || !phone || !email || !password || !confirm_password) {
    return res.render('register', { error: 'All fields are required.', success: null });
  }
  if (password !== confirm_password) {
    return res.render('register', { error: 'Passwords do not match.', success: null });
  }
  if (password.length < 6) {
    return res.render('register', { error: 'Password must be at least 6 characters.', success: null });
  }

  try {
    const [existing] = await db.execute('SELECT id FROM branches WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.render('register', { error: 'This email is already registered.', success: null });
    }
    const hashedPassword = await bcrypt.hash(password, 12);
    await db.execute(
      'INSERT INTO branches (branch_name, director_name, phone, email, password) VALUES (?, ?, ?, ?, ?)',
      [branch_name, director_name, phone, email, hashedPassword]
    );
    res.render('login', { error: null, success: 'Branch registered successfully! Please login.' });
  } catch (err) {
    console.error(err);
    res.render('register', { error: 'Server error. Please try again.', success: null });
  }
};

// Logout
const logout = (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
};

module.exports = { showLogin, login, showRegister, register, logout };
