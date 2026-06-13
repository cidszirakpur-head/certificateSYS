const express = require('express');
const router  = express.Router();
const db      = require('../config/db');

const requireAuth = (req, res, next) => {
  if (!req.session.branchId) return res.redirect('/');
  next();
};

router.get('/dashboard', requireAuth, async (req, res) => {
  const branchId = req.session.branchId;
  try {
    // Fetch real stats for this branch
    const [[totalRow]]  = await db.execute(
      'SELECT COUNT(*) AS total FROM completed_students WHERE branch_id = ?', [branchId]
    );
    const [[passRow]]   = await db.execute(
      "SELECT COUNT(*) AS passed FROM completed_students WHERE branch_id = ? AND grade != 'F'", [branchId]
    );
    const [[failRow]]   = await db.execute(
      "SELECT COUNT(*) AS failed FROM completed_students WHERE branch_id = ? AND grade = 'F'", [branchId]
    );

    const stats = {
      total:  totalRow.total,
      passed: passRow.passed,
      failed: failRow.failed
    };

    res.render('dashboard', { branch: req.session.branchData, stats });
  } catch (err) {
    console.error(err);
    res.render('dashboard', {
      branch: req.session.branchData,
      stats: { total: 0, passed: 0, failed: 0 }
    });
  }
});

module.exports = router;
