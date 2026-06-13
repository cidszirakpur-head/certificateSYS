const express = require('express');
const router  = express.Router();
const {
  showStudents,
  showAddComplete,
  saveComplete
} = require('../controllers/studentController');

const requireAuth = (req, res, next) => {
  if (!req.session.branchId) return res.redirect('/');
  next();
};

router.get('/students',      requireAuth, showStudents);
router.get('/students/add',  requireAuth, showAddComplete);
router.post('/students/add', requireAuth, saveComplete);

module.exports = router;
