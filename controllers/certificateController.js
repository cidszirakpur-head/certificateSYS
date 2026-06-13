const db       = require('../config/db');
const puppeteer = require('puppeteer');
const QRCode    = require('qrcode');
const path      = require('path');
const ejs       = require('ejs');

// ─── Helper: find Chrome executable ─────────────────────────────────────────
// const fs = require('fs');
// function findChrome() {
//   const candidates = [
//     '/opt/google/chrome/chrome',
//     '/usr/bin/google-chrome',
//     '/usr/bin/google-chrome-stable',
//     '/usr/bin/chromium',
//     '/usr/bin/chromium-browser',
//     // common puppeteer cache locations
//     ...(() => {
//       const home = process.env.HOME || '/root';
//       const base = `${home}/.cache/puppeteer/chrome`;
//       try {
//         return fs.readdirSync(base)
//           .map(d => `${base}/${d}/chrome-linux64/chrome`);
//       } catch { return []; }
//     })()
//   ];
//   return candidates.find(p => { try { return fs.existsSync(p); } catch { return false; } })
//     || '/opt/google/chrome/chrome'; // fallback
// }

// const CHROME_PATH = findChrome();

// ─── Helper: launch puppeteer ────────────────────────────────────────────────
// async function launchBrowser() {
//   return puppeteer.launch({
//     executablePath: CHROME_PATH,
//     headless: 'new',
//     args: [
//       '--no-sandbox',
//       '--disable-setuid-sandbox',
//       '--disable-dev-shm-usage',
//       '--disable-gpu',
//       '--no-first-run',
//       '--no-zygote',
//     ]
//   });
// }
async function launchBrowser() {

  if (process.env.NODE_ENV === 'production') {
    return puppeteer.launch({
      executablePath: '/opt/google/chrome/chrome',
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--no-first-run',
        '--no-zygote'
      ]
    });
  }

  return puppeteer.launch({
    headless: true
  });
}
// ─── Helper: format date ─────────────────────────────────────────────────────
function fmtDate(d) {
  if (!d) return '—';
  const date = new Date(d);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
}

// ─── Helper: fetch student + subjects (branch-scoped) ───────────────────────
async function fetchStudent(certId, branchId) {
  const [rows] = await db.execute(
    `SELECT * FROM completed_students
     WHERE certificate_id = ? AND branch_id = ?`,
    [certId, branchId]
  );
  if (rows.length === 0) return null;
  const student = rows[0];

  const [subjects] = await db.execute(
    `SELECT * FROM student_subjects WHERE student_id = ? ORDER BY id ASC`,
    [student.id]
  );
  student.subjects = subjects;
  return student;
}

// ─── GET /certificate ────────────────────────────────────────────────────────
const showDownloadPage = (req, res) => {
  if (!req.session.branchId) return res.redirect('/');
  res.render('downloadCertificate', {
    branch: req.session.branchData,
    error: null,
    certId: ''
  });
};

// ─── POST /certificate/search ────────────────────────────────────────────────
const searchCertificate = async (req, res) => {
  if (!req.session.branchId) return res.redirect('/');
  const certId   = (req.body.cert_id || '').trim().toUpperCase();
  const branchId = req.session.branchId;

  if (!certId) {
    return res.render('downloadCertificate', {
      branch: req.session.branchData, error: 'Please enter a Certificate ID.', certId: ''
    });
  }

  try {
    const student = await fetchStudent(certId, branchId);
    if (!student) {
      return res.render('downloadCertificate', {
        branch: req.session.branchData,
        error: `No record found for "${certId}" in your branch.`,
        certId
      });
    }
    res.render('downloadCertificate', {
      branch: req.session.branchData,
      error: null,
      certId,
      student
    });
  } catch (err) {
    console.error(err);
    res.render('downloadCertificate', {
      branch: req.session.branchData,
      error: 'Server error: ' + err.message,
      certId
    });
  }
};

// ─── GET /certificate/download/:certId ──────────────────────────────────────
const downloadCertificate = async (req, res) => {
  if (!req.session.branchId) return res.redirect('/');
  const certId   = (req.params.certId || '').trim().toUpperCase();
  const branchId = req.session.branchId;

  try {
    const student = await fetchStudent(certId, branchId);
    if (!student) {
      return res.status(404).send('Certificate not found or access denied.');
    }

    // Generate QR code as base64 data URL
    const verifyUrl = `${req.protocol}://${req.get('host')}/verify/${certId}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 180,
      color: { dark: '#1a1a2e', light: '#ffffff' }
    });

    // Prepare template data
    const data = {
      student_name:   student.student_name,
      course_name:    student.course_name,
      phone:          student.phone,
      gender:         student.gender,
      dob:            fmtDate(student.dob),
      start_date:     fmtDate(student.start_date),
      end_date:       fmtDate(student.end_date),
      course_hours:   student.course_hours   || '—',
      training_mode:  student.training_mode  || '—',
      issue_date:     fmtDate(student.issue_date),
      percentage:     student.percentage,
      grade:          student.grade,
      certificate_id: student.certificate_id,
      form_id:        student.form_id,
      branch_name:    req.session.branchData.branch_name,
      director_name:  req.session.branchData.director_name,
      qrCode:         qrDataUrl
    };

    // Render EJS template to HTML string
    const templatePath = path.join(__dirname, '../views/certificateTemplate.ejs');
    const html = await ejs.renderFile(templatePath, data);

    // Generate PDF via Puppeteer
    const browser = await launchBrowser();
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdf = await page.pdf({
        format: 'A4',
        landscape: false,
        printBackground: true,
        margin: { top: '0', right: '0', bottom: '0', left: '0' }
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition',
        `attachment; filename="${student.student_name.replace(/\s+/g, '_')}-Certificate.pdf"`);
      res.send(pdf);
    } finally {
      await browser.close();
    }
  } catch (err) {
    console.error(err);
    res.status(500).send('PDF generation error: ' + err.message);
  }
};

// ─── GET /certificate/reportcard/:certId ─────────────────────────────────────
const downloadReportCard = async (req, res) => {
  if (!req.session.branchId) return res.redirect('/');
  const certId   = (req.params.certId || '').trim().toUpperCase();
  const branchId = req.session.branchId;

  try {
    const student = await fetchStudent(certId, branchId);
    if (!student) {
      return res.status(404).send('Record not found or access denied.');
    }

    // QR code
    const verifyUrl = `${req.protocol}://${req.get('host')}/verify/${certId}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 150,
      color: { dark: '#1a1a2e', light: '#ffffff' }
    });

    const data = {
      student_name:   student.student_name,
      course_name:    student.course_name,
      phone:          student.phone,
      gender:         student.gender,
      dob:            fmtDate(student.dob),
      start_date:     fmtDate(student.start_date),
      end_date:       fmtDate(student.end_date),
      course_hours:   student.course_hours  || '—',
      training_mode:  student.training_mode || '—',
      issue_date:     fmtDate(student.issue_date),
      percentage:     student.percentage,
      grade:          student.grade,
      certificate_id: student.certificate_id,
      form_id:        student.form_id,
      subjects:       student.subjects,
      branch_name:    req.session.branchData.branch_name,
      director_name:  req.session.branchData.director_name,
      qrCode:         qrDataUrl
    };

    const templatePath = path.join(__dirname, '../views/reportCardTemplate.ejs');
    const html = await ejs.renderFile(templatePath, data);

    const browser = await launchBrowser();
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdf = await page.pdf({
        format: 'A4',
        landscape: false,
        printBackground: true,
        margin: { top: '0', right: '0', bottom: '0', left: '0' }
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition',
        `attachment; filename="${student.student_name.replace(/\s+/g, '_')}-ReportCard.pdf"`);
      res.send(pdf);
    } finally {
      await browser.close();
    }
  } catch (err) {
    console.error(err);
    res.status(500).send('PDF generation error: ' + err.message);
  }
};

module.exports = {
  showDownloadPage,
  searchCertificate,
  downloadCertificate,
  downloadReportCard
};
