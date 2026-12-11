import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import initSqlJs, { Database, SqlValue } from 'sql.js';
import { DEFAULT_INSTITUTIONS, formatLocalDateKey, shiftDateKey } from '@hospital/shared';

export interface DbContext {
  db: Database;
  uploadsDir: string;
  queryAll: <T = Record<string, unknown>>(sql: string, params?: SqlValue[]) => T[];
  queryOne: <T = Record<string, unknown>>(sql: string, params?: SqlValue[]) => T | undefined;
  execute: (sql: string, params?: SqlValue[]) => void;
  persist: () => void;
}

function buildMinimalPdf(title: string, bodyLines: string[]): Buffer {
  const safeText = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  // ASCII-transliterated fallback header + UTF-8 metadata so every PDF viewer opens it cleanly
  const contentLines = [
    'BT',
    '/F1 16 Tf',
    '50 760 Td',
    `(${safeText(title)}) Tj`,
    '/F1 11 Tf',
    '0 -28 Td',
    ...bodyLines.flatMap((line) => [`(${safeText(line)}) Tj`, '0 -18 Td']),
    'ET',
  ].join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(contentLines, 'utf8')} >> stream\n${contentLines}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj + '\n';
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function todayAt(hours: number, minutes: number): string {
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export async function createDatabase(options?: {
  dbFilePath?: string | null;
  uploadsDir?: string;
}): Promise<DbContext> {
  const SQL = await initSqlJs();
  const dbFilePath = options?.dbFilePath === undefined
    ? path.resolve(__dirname, '../../data/hospital.db')
    : options.dbFilePath;
  const uploadsDir = options?.uploadsDir ?? path.resolve(__dirname, '../../uploads');

  fs.mkdirSync(uploadsDir, { recursive: true });
  if (dbFilePath) {
    fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
  }

  const existingBuffer =
    dbFilePath && fs.existsSync(dbFilePath) ? fs.readFileSync(dbFilePath) : undefined;
  const db = existingBuffer ? new SQL.Database(existingBuffer) : new SQL.Database();

  const persist = () => {
    if (!dbFilePath) return;
    const data = db.export();
    fs.writeFileSync(dbFilePath, Buffer.from(data));
  };

  const queryAll = <T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  };

  const queryOne = <T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T | undefined => {
    return queryAll<T>(sql, params)[0];
  };

  const execute = (sql: string, params: SqlValue[] = []): void => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    stmt.step();
    stmt.free();
    persist();
  };

  db.run(`
    CREATE TABLE IF NOT EXISTS institutions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      departments_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      login TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      initials TEXT NOT NULL,
      institution_id TEXT NOT NULL DEFAULT 'inst-1',
      institution_name TEXT NOT NULL DEFAULT 'Стационар №1, г. Иваново',
      department TEXT NOT NULL,
      post_number INTEGER,
      ward_number TEXT,
      oms_policy TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hospital_cases (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      doctor_id TEXT NOT NULL,
      patient_age INTEGER NOT NULL,
      institution_id TEXT NOT NULL DEFAULT 'inst-1',
      institution_name TEXT NOT NULL DEFAULT 'Стационар №1, г. Иваново',
      department TEXT NOT NULL DEFAULT 'Пульмонология',
      ward_number TEXT NOT NULL,
      post_number INTEGER NOT NULL,
      diagnosis TEXT NOT NULL,
      status_label TEXT NOT NULL,
      status_variant TEXT NOT NULL,
      regimen TEXT NOT NULL,
      treatment_day INTEGER NOT NULL,
      treatment_start_date TEXT NOT NULL DEFAULT '',
      treatment_end_date TEXT NOT NULL DEFAULT '',
      case_status TEXT NOT NULL DEFAULT 'ACTIVE',
      next_highlight TEXT,
      admitted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS examinations (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      doctor_id TEXT NOT NULL,
      complaints TEXT NOT NULL,
      objective_status TEXT NOT NULL,
      summary TEXT NOT NULL,
      examined_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medical_documents (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      uploaded_by TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      instructions TEXT NOT NULL,
      location_or_note TEXT,
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL,
      created_by TEXT NOT NULL,
      completed_by TEXT,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sos_alerts (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      ward_number TEXT NOT NULL,
      post_number INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      accepted_by TEXT,
      accepted_at TEXT
    );
  `);

  // Safe column migrations for existing hospital.db files
  const ensureColumn = (table: string, col: string, definition: string) => {
    const cols = queryAll<{ name: string }>(`PRAGMA table_info(${table})`);
    if (!cols.some((c) => c.name === col)) {
      db.run(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition}`);
      persist();
    }
  };
  ensureColumn('users', 'institution_id', "TEXT NOT NULL DEFAULT 'inst-1'");
  ensureColumn('users', 'institution_name', "TEXT NOT NULL DEFAULT 'Стационар №1, г. Иваново'");
  ensureColumn('hospital_cases', 'institution_id', "TEXT NOT NULL DEFAULT 'inst-1'");
  ensureColumn('hospital_cases', 'institution_name', "TEXT NOT NULL DEFAULT 'Стационар №1, г. Иваново'");
  ensureColumn('hospital_cases', 'department', "TEXT NOT NULL DEFAULT 'Пульмонология'");
  ensureColumn('hospital_cases', 'treatment_start_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('hospital_cases', 'treatment_end_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('hospital_cases', 'case_status', "TEXT NOT NULL DEFAULT 'ACTIVE'");

  const todayKey = formatLocalDateKey(new Date());
  execute(
    `UPDATE hospital_cases SET treatment_start_date = ? WHERE treatment_start_date = '' OR treatment_start_date IS NULL`,
    [shiftDateKey(todayKey, -3)],
  );
  execute(
    `UPDATE hospital_cases SET treatment_end_date = ? WHERE treatment_end_date = '' OR treatment_end_date IS NULL`,
    [shiftDateKey(todayKey, 4)],
  );

  const instCount = queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM institutions');
  if (!instCount || instCount.cnt === 0) {
    for (const inst of DEFAULT_INSTITUTIONS) {
      execute(
        `INSERT INTO institutions (id, name, short_name, city, address, departments_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          inst.id,
          inst.name,
          inst.shortName,
          inst.city,
          inst.address,
          JSON.stringify(inst.departments),
        ],
      );
    }
  }

  const countRow = queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
  if (!countRow || countRow.cnt === 0) {
    seedInitialData({ queryAll, queryOne, execute, persist, uploadsDir, db });
  }

  return { db, uploadsDir, queryAll, queryOne, execute, persist };
}

function seedInitialData(ctx: DbContext): void {
  const demoPassHash = bcrypt.hashSync('123456', 8);
  const now = new Date().toISOString();
  const todayKey = formatLocalDateKey(new Date());

  const users = [
    [
      'u-patient-1',
      'PATIENT',
      '10482-26',
      demoPassHash,
      'Иванов Иван Иванович',
      'ИИ',
      'inst-1',
      'Стационар №1, г. Иваново',
      'Пульмонология',
      2,
      '204',
      '5482 •••• •••• 1923',
      now,
    ],
    [
      'u-patient-2',
      'PATIENT',
      '10490-26',
      demoPassHash,
      'Петров Сергей Михайлович',
      'ПС',
      'inst-1',
      'Стационар №1, г. Иваново',
      'Пульмонология',
      2,
      '204',
      '7120 •••• •••• 4410',
      now,
    ],
    [
      'u-patient-3',
      'PATIENT',
      '10465-26',
      demoPassHash,
      'Сидорова Анна Павловна',
      'СА',
      'inst-1',
      'Стационар №1, г. Иваново',
      'Пульмонология',
      2,
      '201',
      '3912 •••• •••• 8801',
      now,
    ],
    [
      'u-doctor-1',
      'DOCTOR',
      'smirnov',
      demoPassHash,
      'Д-р Смирнов А.В.',
      'СА',
      'inst-1',
      'Стационар №1, г. Иваново',
      'Пульмонология',
      null,
      null,
      null,
      now,
    ],
    [
      'u-doctor-2',
      'DOCTOR',
      'orlov',
      demoPassHash,
      'Д-р Орлов Д.С.',
      'ОД',
      'inst-2',
      'ОКБ г. Иваново',
      'Пульмонология',
      null,
      null,
      null,
      now,
    ],
    [
      'u-nurse-1',
      'NURSE',
      'kovaleva',
      demoPassHash,
      'Медсестра Ковалева Е.Н.',
      'КЕ',
      'inst-1',
      'Стационар №1, г. Иваново',
      'Пульмонология • Палаты 201–206',
      2,
      null,
      null,
      now,
    ],
  ];

  for (const u of users) {
    ctx.execute(
      `INSERT INTO users (id, role, login, password_hash, full_name, initials, institution_id, institution_name, department, post_number, ward_number, oms_policy, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      u,
    );
  }

  const cases = [
    [
      'case-1',
      'u-patient-1',
      'u-doctor-1',
      45,
      'inst-1',
      'Стационар №1, г. Иваново',
      'Пульмонология',
      '204',
      2,
      'Острый правосторонний бронхит',
      'Стабильный (4-й день)',
      'success',
      'Палатный',
      4,
      shiftDateKey(todayKey, -3),
      shiftDateKey(todayKey, 4),
      'ACTIVE',
      null,
      todayAt(9, 0),
    ],
    [
      'case-2',
      'u-patient-2',
      'u-doctor-1',
      58,
      'inst-1',
      'Стационар №1, г. Иваново',
      'Пульмонология',
      '204',
      2,
      'Внебольничная пневмония средней тяжести',
      'Требует контроля SpO2',
      'warning',
      'Полупостельный',
      3,
      shiftDateKey(todayKey, -2),
      shiftDateKey(todayKey, 7),
      'ACTIVE',
      'Назначена бронхоскопия на сегодня в 11:30',
      todayAt(8, 0),
    ],
    [
      'case-3',
      'u-patient-3',
      'u-doctor-1',
      62,
      'inst-1',
      'Стационар №1, г. Иваново',
      'Пульмонология',
      '201',
      2,
      'Бронхиальная астма, фаза обострения',
      'Кислородная поддержка',
      'info',
      'Палатный',
      5,
      shiftDateKey(todayKey, -4),
      shiftDateKey(todayKey, 5),
      'ACTIVE',
      'Динамика после ингаляций положительная',
      todayAt(8, 30),
    ],
  ];

  for (const c of cases) {
    ctx.execute(
      `INSERT INTO hospital_cases (id, patient_id, doctor_id, patient_age, institution_id, institution_name, department, ward_number, post_number, diagnosis, status_label, status_variant, regimen, treatment_day, treatment_start_date, treatment_end_date, case_status, next_highlight, admitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      c,
    );
  }

  ctx.execute(
    `INSERT INTO examinations (id, case_id, doctor_id, complaints, objective_status, summary, examined_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      'exam-1',
      'case-1',
      'u-doctor-1',
      'Жалобы на сухой кашель уменьшились.',
      'Дыхание везикулярное, сухих хрипов нет. SpO2 98%.',
      'Динамика положительная, режим палатный.',
      todayAt(10, 30),
    ],
  );

  ctx.execute(
    `INSERT INTO examinations (id, case_id, doctor_id, complaints, objective_status, summary, examined_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      'exam-2',
      'case-2',
      'u-doctor-1',
      'Умеренная одышка при нагрузке, температура 37.3 C.',
      'В нижних отделах справа ослабленное дыхание. SpO2 95%.',
      'Контроль SpO2 каждые 2 часа, подготовка к бронхоскопии.',
      todayAt(9, 45),
    ],
  );

  const sampleDocs = [
    {
      id: 'doc-1',
      caseId: 'case-1',
      title: 'Осмотр пульмонолога',
      category: 'Смирнов А.В.',
      fileName: 'Protokol_osmotra_pulmonolog.pdf',
      pdfTitle: 'Hospital.ru - Pulmonology Exam Protocol',
      lines: [
        'Patient: Ivanov Ivan Ivanovich (Ward 204)',
        'Doctor: Dr. Smirnov A.V.',
        'Diagnosis: Acute right-sided bronchitis',
        'SpO2: 98%, positive dynamics, ward regimen.',
      ],
    },
    {
      id: 'doc-2',
      caseId: 'case-1',
      title: 'Рентгенография легких (ОГК)',
      category: 'Лучевая диагн.',
      fileName: 'Rentgen_OGK_14102026.pdf',
      pdfTitle: 'Hospital.ru - Chest X-Ray Report',
      lines: [
        'Patient: Ivanov Ivan Ivanovich (Ward 204)',
        'Department: Radiology',
        'Result: No focal infiltrative changes detected.',
      ],
    },
    {
      id: 'doc-3',
      caseId: 'case-1',
      title: 'Развернутый анализ крови (ОАК)',
      category: 'КДЛ',
      fileName: 'OAK_analiz_14102026.pdf',
      pdfTitle: 'Hospital.ru - Complete Blood Count',
      lines: [
        'Patient: Ivanov Ivan Ivanovich (Ward 204)',
        'WBC: 8.4 x10^9/L | HGB: 142 g/L | PLT: 240 x10^9/L',
        'ESR: 14 mm/h',
      ],
    },
  ];

  for (const d of sampleDocs) {
    const filePath = path.join(ctx.uploadsDir, d.fileName);
    const pdfBuf = buildMinimalPdf(d.pdfTitle, d.lines);
    fs.writeFileSync(filePath, pdfBuf);
    ctx.execute(
      `INSERT INTO medical_documents (id, case_id, uploaded_by, title, category, file_name, file_size_bytes, mime_type, storage_path, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        d.id,
        d.caseId,
        'u-doctor-1',
        d.title,
        d.category,
        d.fileName,
        pdfBuf.length,
        'application/pdf',
        filePath,
        todayAt(10, 0),
      ],
    );
  }

  const prescriptions = [
    [
      'rx-1',
      'case-1',
      'MEDICATION',
      'Амоксиклав 1000 мг',
      '1 таб. после еды • перорально',
      'Врач: Смирнов А.В.',
      todayAt(8, 30),
      'DONE',
      'u-nurse-1',
      'u-nurse-1',
      todayAt(8, 32),
    ],
    [
      'rx-2',
      'case-1',
      'PROCEDURE',
      'Ингаляции небулайзером',
      'Амброксол + физраствор',
      'Кабинет 312 • 3 этаж (физио)',
      todayAt(11, 0),
      'DONE',
      'u-nurse-1',
      'u-nurse-1',
      todayAt(11, 10),
    ],
    [
      'rx-3',
      'case-1',
      'MEDICATION',
      'Амброксол 30 мг',
      '1 таб. перед едой • муколитик',
      'Врач: Смирнов А.В.',
      todayAt(14, 0),
      'PENDING',
      'u-nurse-1',
      null,
      null,
    ],
    [
      'rx-4',
      'case-1',
      'EXAM',
      'Спирометрия (ФВД)',
      'Функция внешнего дыхания',
      'Кабинет 208 • 2 этаж (ФД)',
      todayAt(15, 30),
      'PENDING',
      'u-doctor-1',
      null,
      null,
    ],
    [
      'rx-5',
      'case-1',
      'MEDICATION',
      'Амоксиклав 1000 мг',
      '1 таб. после еды • перорально',
      'Вечерний приём',
      todayAt(20, 30),
      'PENDING',
      'u-nurse-1',
      null,
      null,
    ],
    [
      'rx-6',
      'case-2',
      'SURGERY',
      'Диагностическая бронхоскопия',
      'Натощак, подготовка к манипуляции',
      'Операционная №2',
      todayAt(11, 30),
      'PENDING',
      'u-doctor-1',
      null,
      null,
    ],
    [
      'rx-7',
      'case-3',
      'PROCEDURE',
      'В/в инфузия: Эуфиллин 2.4% 10 мл',
      'Скорость: 40 кап/мин • Пульс N',
      'Палата 201',
      todayAt(14, 30),
      'PENDING',
      'u-nurse-1',
      null,
      null,
    ],
    [
      'rx-8',
      'case-3',
      'EXAM',
      'Забор крови ОАК',
      'Передано в клиническую лабораторию',
      'Процедурный кабинет',
      todayAt(8, 45),
      'DONE',
      'u-nurse-1',
      'u-nurse-1',
      todayAt(8, 45),
    ],
  ];

  for (const p of prescriptions) {
    ctx.execute(
      `INSERT INTO prescriptions (id, case_id, type, title, instructions, location_or_note, scheduled_at, status, created_by, completed_by, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      p,
    );
  }
}
