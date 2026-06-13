const express  = require('express');
const router   = express.Router();
const db       = require('../config/db');
const bcrypt   = require('bcryptjs');

const requireAuth = (req, res, next) => {
  if (!req.session.branchId) return res.redirect('/');
  next();
};

// ─── GET /verify (in-portal search page) ────────────────────────────────────
router.get('/verify', requireAuth, (req, res) => {
  res.render('verifyPortal', {
    branch: req.session.branchData,
    error: null, certId: '', student: null
  });
});

// ─── POST /verify/search (in-portal, branch-scoped) ─────────────────────────
router.post('/verify/search', requireAuth, async (req, res) => {
  const certId   = (req.body.cert_id || '').trim().toUpperCase();
  const branchId = req.session.branchId;

  if (!certId) {
    return res.render('verifyPortal', {
      branch: req.session.branchData,
      error: 'Please enter a Certificate ID.', certId: '', student: null
    });
  }

  try {
    const [rows] = await db.execute(
      'SELECT * FROM completed_students WHERE certificate_id = ? AND branch_id = ?',
      [certId, branchId]
    );
    if (rows.length === 0) {
      return res.render('verifyPortal', {
        branch: req.session.branchData,
        error: `No record found for "${certId}" in your branch.`,
        certId, student: null
      });
    }
    res.render('verifyPortal', {
      branch: req.session.branchData,
      error: null, certId,
      student: rows[0]
    });
  } catch (err) {
    console.error(err);
    res.render('verifyPortal', {
      branch: req.session.branchData,
      error: 'Server error: ' + err.message, certId, student: null
    });
  }
});

// ─── GET /branch/edit ────────────────────────────────────────────────────────
router.get('/branch/edit', requireAuth, (req, res) => {
  res.render('editBranch', {
    branch: req.session.branchData,
    error: null, success: null
  });
});

// ─── POST /branch/edit ───────────────────────────────────────────────────────
router.post('/branch/edit', requireAuth, async (req, res) => {
  const { branch_name, director_name, phone, new_password, confirm_password } = req.body;
  const branchId = req.session.branchId;

  if (!branch_name || !director_name || !phone) {
    return res.render('editBranch', {
      branch: req.session.branchData,
      error: 'Branch name, director name and phone are required.',
      success: null
    });
  }

  if (new_password && new_password !== confirm_password) {
    return res.render('editBranch', {
      branch: req.session.branchData,
      error: 'New passwords do not match.',
      success: null
    });
  }

  if (new_password && new_password.length < 6) {
    return res.render('editBranch', {
      branch: req.session.branchData,
      error: 'New password must be at least 6 characters.',
      success: null
    });
  }

  try {
    if (new_password) {
      const hashed = await bcrypt.hash(new_password, 12);
      await db.execute(
        'UPDATE branches SET branch_name=?, director_name=?, phone=?, password=? WHERE id=?',
        [branch_name.trim(), director_name.trim(), phone.trim(), hashed, branchId]
      );
    } else {
      await db.execute(
        'UPDATE branches SET branch_name=?, director_name=?, phone=? WHERE id=?',
        [branch_name.trim(), director_name.trim(), phone.trim(), branchId]
      );
    }

    // Refresh session data
    req.session.branchData = {
      ...req.session.branchData,
      branch_name:   branch_name.trim(),
      director_name: director_name.trim(),
      phone:         phone.trim()
    };

    res.render('editBranch', {
      branch: req.session.branchData,
      error: null,
      success: 'Branch details updated successfully.'
    });
  } catch (err) {
    console.error(err);
    res.render('editBranch', {
      branch: req.session.branchData,
      error: 'Server error: ' + err.message,
      success: null
    });
  }
});

module.exports = router;
