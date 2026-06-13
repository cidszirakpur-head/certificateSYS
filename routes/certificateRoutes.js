const express = require('express');
const router  = express.Router();
const {
  showDownloadPage,
  searchCertificate,
  downloadCertificate,
  downloadReportCard
} = require('../controllers/certificateController');

const requireAuth = (req, res, next) => {
  if (!req.session.branchId) return res.redirect('/');
  next();
};

router.get('/certificate',                            requireAuth, showDownloadPage);
router.post('/certificate/search',                    requireAuth, searchCertificate);
router.get('/certificate/download/:certId',           requireAuth, downloadCertificate);
router.get('/certificate/reportcard/:certId',         requireAuth, downloadReportCard);

module.exports = router;
