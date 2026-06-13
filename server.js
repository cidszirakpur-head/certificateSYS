const express = require('express');
const session = require('express-session');
const path = require('path');
const db = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const studentRoutes     = require('./routes/studentRoutes');
const certificateRoutes = require('./routes/certificateRoutes');
const verifyRoutes      = require('./routes/verifyRoutes');
const branchRoutes      = require('./routes/branchRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Body parser
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Session
app.use(session({
  secret: 'scr_system_secret_key_2024',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 8 // 8 hours
  }
}));

// Auto-create database and table
const initDB = async () => {
  try {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS branches (
        id INT AUTO_INCREMENT PRIMARY KEY,
        branch_name VARCHAR(100) NOT NULL,
        director_name VARCHAR(100) NOT NULL,
        phone VARCHAR(20) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.execute(`
      CREATE TABLE IF NOT EXISTS completed_students (
        id             INT AUTO_INCREMENT PRIMARY KEY,
        branch_id      INT          NOT NULL,
        form_id        VARCHAR(20)  NOT NULL,
        certificate_id VARCHAR(30)  NOT NULL,
        student_name   VARCHAR(150) NOT NULL,
        phone          VARCHAR(20)  NOT NULL,
        gender         VARCHAR(10)  NOT NULL,
        dob            DATE,
        course_name    VARCHAR(150) NOT NULL,
        start_date     DATE,
        end_date       DATE,
        course_hours   VARCHAR(20),
        training_mode  VARCHAR(50),
        percentage     DECIMAL(5,2) DEFAULT 0,
        grade          VARCHAR(5),
        issue_date     DATE         NOT NULL,
        created_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_cert_per_branch (branch_id, certificate_id),
        UNIQUE KEY unique_form_per_branch (branch_id, form_id),
        FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
      )
    `);
    await db.execute(`
      CREATE TABLE IF NOT EXISTS student_subjects (
        id             INT AUTO_INCREMENT PRIMARY KEY,
        student_id     INT          NOT NULL,
        subject_name   VARCHAR(100) NOT NULL,
        theory_marks   DECIMAL(6,2) DEFAULT 0,
        practical_marks DECIMAL(6,2) DEFAULT 0,
        total_marks    DECIMAL(6,2) DEFAULT 0,
        FOREIGN KEY (student_id) REFERENCES completed_students(id) ON DELETE CASCADE
      )
    `);
    // Migration: add branch_id to completed_students if it doesn't exist
    try {
      await db.execute(`ALTER TABLE completed_students ADD COLUMN branch_id INT NOT NULL DEFAULT 1 AFTER id`);
      console.log('✅ Migrated: branch_id column added to completed_students');
    } catch (e) {
      // Column already exists – ignore duplicate column error (1060)
      if (e.errno !== 1060) console.warn('Migration note:', e.message);
    }
    console.log('✅ Database table ready.');
  } catch (err) {
    console.error('❌ DB init error:', err.message);
  }
};

initDB();

// Routes
app.use('/', authRoutes);
app.use('/', dashboardRoutes);
app.use('/', studentRoutes);
app.use('/', certificateRoutes);
app.use('/', verifyRoutes);
app.use('/', branchRoutes);

// 404
app.use((req, res) => {
  res.status(404).send('<h2>404 - Page Not Found</h2><a href="/">Go back</a>');
});

app.listen(PORT, () => {
  console.log(`🚀 SCR System running at http://localhost:${PORT}`);
});
