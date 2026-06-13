const express = require('express');
const router  = express.Router();
const db      = require('../config/db');

// Public verification page — no auth required
// QR codes point to /verify/CIDS-2026-0005
router.get('/verify/:certId', async (req, res) => {
  const certId = (req.params.certId || '').trim().toUpperCase();
  if (!certId) return res.redirect('/');

  try {
    const [rows] = await db.execute(
      `SELECT cs.*, b.branch_name, b.director_name, b.phone AS branch_phone, b.email AS branch_email
       FROM completed_students cs
       JOIN branches b ON b.id = cs.branch_id
       WHERE cs.certificate_id = ?`,
      [certId]
    );

    if (rows.length === 0) {
      return res.render('verify', { certId, student: null, error: 'Certificate not found.' });
    }

    const student = rows[0];
    const [subjects] = await db.execute(
      `SELECT * FROM student_subjects WHERE student_id = ? ORDER BY id ASC`,
      [student.id]
    );
    student.subjects = subjects;

    res.render('verify', { certId, student, error: null });
  } catch (err) {
    console.error(err);
    res.render('verify', { certId, student: null, error: 'Server error: ' + err.message });
  }
});

module.exports = router;
