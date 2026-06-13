const db = require('../config/db');

// ─── Helpers ────────────────────────────────────────────────────────────────

function calcGrade(pct) {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  return 'F';
}

// IDs are per-branch (can repeat across branches, unique within branch)
async function nextFormId() {
  const [rows] = await db.execute(
    "SELECT form_id FROM completed_students ORDER BY id DESC LIMIT 1"
  );

  if (rows.length === 0) {
    return "FORM-0001";
  }

  const last = parseInt(rows[0].form_id.split("-")[1], 10);

  return "FORM-" + String(last + 1).padStart(4, "0");
}

async function nextCertId() {
  const year = new Date().getFullYear();

  const [rows] = await db.execute(
    "SELECT certificate_id FROM completed_students ORDER BY id DESC LIMIT 1"
  );

  if (rows.length === 0) {
    return `CIDS-${year}-0001`;
  }

  const lastId = rows[0].certificate_id;
  const parts = lastId.split("-");

  const last = parseInt(parts[2], 10);

  return `CIDS-${year}-${String(last + 1).padStart(4, "0")}`;
}
// ─── GET /students ───────────────────────────────────────────────────────────

const showStudents = async (req, res) => {
  if (!req.session.branchId) return res.redirect('/');
  const branchId = req.session.branchId;

  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 15;
    const offset = (page - 1) * limit;
    const search = (req.query.search || '').trim();

    let whereClause = 'WHERE s.branch_id = ?';
    let params = [branchId];

    if (search) {
      whereClause += ` AND (
        s.student_name   LIKE ? OR
        s.form_id        LIKE ? OR
        s.certificate_id LIKE ? OR
        s.course_name    LIKE ? OR
        s.phone          LIKE ?
      )`;
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    const [[{ total }]] = await db.execute(
      `SELECT COUNT(*) AS total FROM completed_students s ${whereClause}`,
      params
    );

    const [students] = await db.execute(
      `SELECT s.id, s.form_id, s.certificate_id, s.student_name,
              s.phone, s.course_name, s.percentage, s.grade, s.issue_date
       FROM completed_students s
       ${whereClause}
       ORDER BY s.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    const totalPages = Math.ceil(total / limit);

    res.render('completeStudents', {
      students, search, page, totalPages, total,
      branch: req.session.branchData
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error: ' + err.message);
  }
};

// ─── GET /students/add ───────────────────────────────────────────────────────

const showAddComplete = async (req, res) => {
  if (!req.session.branchId) return res.redirect('/');
  try {
    const branchId = req.session.branchId;
    const formId = await nextFormId();
    const certId = await nextCertId();
    res.render('addComplete', {
      formId, certId, error: null,
      branch: req.session.branchData
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error: ' + err.message);
  }
};

// ─── POST /students/add ──────────────────────────────────────────────────────

const saveComplete = async (req, res) => {
  if (!req.session.branchId) return res.redirect('/');
  const branchId = req.session.branchId;

  const {
    student_name, phone, gender, dob,
    course_name, start_date, end_date, course_hours,
    training_mode, issue_date,
    subject_name, theory_marks, practical_marks
  } = req.body;

  const names = Array.isArray(subject_name) ? subject_name : [subject_name];
  const theories = Array.isArray(theory_marks) ? theory_marks : [theory_marks];
  const practicals = Array.isArray(practical_marks) ? practical_marks : [practical_marks];

  if (!student_name || !phone || !course_name || !issue_date || !names[0]) {
    const formId = await nextFormId(branchId);
    const certId = await nextCertId(branchId);
    return res.render('addComplete', {
      formId, certId, branch: req.session.branchData,
      error: 'All fields and at least one subject are required.'
    });
  }

  let totalObtained = 0;
  let totalMax = 0;
  const subjects = names.map((name, i) => {
    const th = parseFloat(theories[i]) || 0;
    const pr = parseFloat(practicals[i]) || 0;
    const tot = th + pr;
    totalObtained += tot;
    totalMax += 100;
    return { name: name.trim(), th, pr, tot };
  });

  const percentage = totalMax > 0
    ? parseFloat(((totalObtained / totalMax) * 100).toFixed(2))
    : 0;
  const grade = calcGrade(percentage);

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const formId = await nextFormId();
    const certId = await nextCertId();

    const [result] = await conn.execute(
      `INSERT INTO completed_students
        (branch_id, form_id, certificate_id, student_name, phone, gender, dob,
         course_name, start_date, end_date, course_hours, training_mode,
         percentage, grade, issue_date)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [branchId, formId, certId, student_name.trim(), phone.trim(), gender, dob,
        course_name.trim(), start_date, end_date, course_hours, training_mode,
        percentage, grade, issue_date]
    );

    const studentId = result.insertId;
    for (const s of subjects) {
      await conn.execute(
        `INSERT INTO student_subjects (student_id, subject_name, theory_marks, practical_marks, total_marks)
         VALUES (?,?,?,?,?)`,
        [studentId, s.name, s.th, s.pr, s.tot]
      );
    }

    await conn.commit();
    res.redirect('/students');
  } catch (err) {
    await conn.rollback();
    console.error(err);
    const formId = await nextFormId();
    const certId = await nextCertId();
    res.render('addComplete', {
      formId, certId, branch: req.session.branchData,
      error: 'Database error: ' + err.message
    });
  } finally {
    conn.release();
  }
};

module.exports = { showStudents, showAddComplete, saveComplete };
