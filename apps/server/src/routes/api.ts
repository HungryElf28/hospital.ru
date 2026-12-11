import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import express, { Router } from 'express';
import multer from 'multer';
import { Server as SocketIOServer } from 'socket.io';
import {
  CreateExaminationRequest,
  CreatePrescriptionBatchRequest,
  CreatePrescriptionRequest,
  CreateSosRequest,
  DemoLoginRequest,
  Examination,
  HospitalCaseDetail,
  HospitalCaseStatus,
  HospitalCaseSummary,
  LoginRequest,
  MedicalDocument,
  MedicalInstitution,
  Prescription,
  ReadmitPatientRequest,
  RegisterRequest,
  SOCKET_EVENTS,
  SosAlert,
  UpdateExaminationRequest,
  UpdatePrescriptionStatusRequest,
  UpdateTreatmentTermRequest,
  UserProfile,
  UserRole,
  buildLocalIsoTimestamp,
  enumerateDateKeys,
  formatDateKeyWithOffset,
  formatLocalDateKey,
  isTreatmentExpired,
  parseStrictTimeHHMM,
  shiftDateKey,
  validatePassword,
} from '@hospital/shared';
import { DbContext } from '../db/database';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  requireRole,
  signAuthToken,
} from '../middleware/auth';

interface UserRow {
  id: string;
  role: UserRole;
  login: string;
  password_hash: string;
  full_name: string;
  initials: string;
  institution_id: string;
  institution_name: string;
  department: string;
  post_number: number | null;
  ward_number: string | null;
  oms_policy: string | null;
}

function toUserProfile(row: UserRow): UserProfile {
  return {
    id: row.id,
    role: row.role,
    login: row.login,
    fullName: row.full_name,
    initials: row.initials,
    institutionId: row.institution_id || 'inst-1',
    institutionName: row.institution_name || 'Стационар №1, г. Иваново',
    department: row.department,
    postNumber: row.post_number ?? undefined,
    wardNumber: row.ward_number ?? undefined,
    omsPolicy: row.oms_policy ?? undefined,
  };
}

function makeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ПЛ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createApiRouter(ctx: DbContext, io: SocketIOServer): Router {
  const router = express.Router();

  const getUserRowById = (id: string) =>
    ctx.queryOne<UserRow>('SELECT * FROM users WHERE id = ?', [id]);

  const requireAuth = createAuthMiddleware((id) => {
    const row = getUserRowById(id);
    return row ? toUserProfile(row) : undefined;
  });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ctx.uploadsDir),
    filename: (_req, file, cb) => {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}_${safeName}`);
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB per design D2
    fileFilter: (_req, file, cb) => {
      if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
        cb(null, true);
      } else {
        cb(new Error('Допускаются только файлы формата PDF'));
      }
    },
  });

  const mapCaseSummary = (row: Record<string, unknown>): HospitalCaseSummary => ({
    id: String(row.id),
    patientId: String(row.patient_id),
    patientName: String(row.patient_name),
    patientAge: Number(row.patient_age),
    institutionId: String(row.institution_id || 'inst-1'),
    institutionName: String(row.institution_name || 'Стационар №1, г. Иваново'),
    department: String(row.department || 'Пульмонология'),
    wardNumber: String(row.ward_number),
    postNumber: Number(row.post_number),
    diagnosis: String(row.diagnosis),
    statusLabel: String(row.status_label),
    statusVariant: row.status_variant as HospitalCaseSummary['statusVariant'],
    regimen: String(row.regimen),
    doctorId: String(row.doctor_id),
    doctorName: String(row.doctor_name),
    treatmentDay: Number(row.treatment_day),
    treatmentStartDate: String(row.treatment_start_date || formatLocalDateKey(new Date())),
    treatmentEndDate: String(row.treatment_end_date || shiftDateKey(formatLocalDateKey(new Date()), 7)),
    caseStatus: (row.case_status as HospitalCaseStatus) || 'ACTIVE',
    documentCount: Number(row.document_count ?? 0),
    nextHighlight: row.next_highlight ? String(row.next_highlight) : undefined,
  });

  const getDefaultCaseId = (user: UserProfile): string | undefined => {
    if (user.role !== 'PATIENT') return undefined;
    const active = ctx.queryOne<{ id: string }>(
      `SELECT id FROM hospital_cases WHERE patient_id = ? AND case_status = 'ACTIVE' ORDER BY admitted_at DESC LIMIT 1`,
      [user.id],
    );
    if (active) return active.id;
    const latest = ctx.queryOne<{ id: string }>(
      `SELECT id FROM hospital_cases WHERE patient_id = ? ORDER BY admitted_at DESC LIMIT 1`,
      [user.id],
    );
    return latest?.id;
  };

  const getInstitutionById = (instId: string): MedicalInstitution | undefined => {
    const row = ctx.queryOne<Record<string, unknown>>(
      'SELECT * FROM institutions WHERE id = ?',
      [instId],
    );
    if (!row) return undefined;
    return {
      id: String(row.id),
      name: String(row.name),
      shortName: String(row.short_name),
      city: String(row.city),
      address: String(row.address),
      departments: JSON.parse(String(row.departments_json)) as string[],
    };
  };

  const fetchCaseSummary = (caseId: string): HospitalCaseSummary | undefined => {
    const row = ctx.queryOne<Record<string, unknown>>(
      `SELECT hc.*,
              p.full_name AS patient_name,
              d.full_name AS doctor_name,
              (SELECT COUNT(*) FROM medical_documents md WHERE md.case_id = hc.id) AS document_count
       FROM hospital_cases hc
       JOIN users p ON p.id = hc.patient_id
       JOIN users d ON d.id = hc.doctor_id
       WHERE hc.id = ?`,
      [caseId],
    );
    return row ? mapCaseSummary(row) : undefined;
  };

  const fetchSosById = (sosId: string): SosAlert | undefined => {
    const row = ctx.queryOne<Record<string, unknown>>(
      `SELECT s.*,
              p.full_name AS patient_name,
              hc.patient_age,
              hc.diagnosis,
              d.full_name AS doctor_name,
              a.full_name AS accepted_by_name
       FROM sos_alerts s
       JOIN users p ON p.id = s.patient_id
       JOIN hospital_cases hc ON hc.id = s.case_id
       JOIN users d ON d.id = hc.doctor_id
       LEFT JOIN users a ON a.id = s.accepted_by
       WHERE s.id = ?`,
      [sosId],
    );
    if (!row) return undefined;
    return {
      id: String(row.id),
      caseId: String(row.case_id),
      patientId: String(row.patient_id),
      patientName: String(row.patient_name),
      patientAge: Number(row.patient_age),
      wardNumber: String(row.ward_number),
      postNumber: Number(row.post_number),
      diagnosis: String(row.diagnosis),
      doctorName: String(row.doctor_name),
      status: row.status as SosAlert['status'],
      createdAt: String(row.created_at),
      acceptedBy: row.accepted_by ? String(row.accepted_by) : undefined,
      acceptedByName: row.accepted_by_name ? String(row.accepted_by_name) : undefined,
      acceptedAt: row.accepted_at ? String(row.accepted_at) : undefined,
    };
  };

  // Healthcheck
  router.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'hospital-server', time: new Date().toISOString() });
  });

  // Public list of medical institutions
  router.get('/institutions', (_req, res) => {
    const rows = ctx.queryAll<Record<string, unknown>>('SELECT * FROM institutions ORDER BY id ASC');
    const institutions: MedicalInstitution[] = rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      shortName: String(r.short_name),
      city: String(r.city),
      address: String(r.address),
      departments: JSON.parse(String(r.departments_json)) as string[],
    }));
    res.json({ institutions });
  });

  // Auth: register as Patient, Doctor, or Nurse with institution selection
  router.post('/auth/register', (req, res) => {
    const body = req.body as RegisterRequest;
    if (
      !body.role ||
      !['PATIENT', 'DOCTOR', 'NURSE'].includes(body.role) ||
      !body.login?.trim() ||
      !body.password ||
      !body.fullName?.trim() ||
      !body.institutionId?.trim() ||
      !body.department?.trim()
    ) {
      return res.status(400).json({
        error: 'Заполните роль, ФИО, логин, пароль, медучреждение и отделение',
      });
    }
    const pwdError = validatePassword(body.password, body.login);
    if (pwdError) {
      return res.status(400).json({ error: pwdError });
    }

    const inst = getInstitutionById(body.institutionId.trim());
    if (!inst) {
      return res.status(400).json({ error: 'Выбранное медучреждение не найдено' });
    }

    const loginNorm = body.login.trim();
    const existing = ctx.queryOne<{ id: string }>('SELECT id FROM users WHERE login = ?', [loginNorm]);
    if (existing) {
      return res.status(409).json({ error: 'Пользователь с таким логином уже зарегистрирован' });
    }

    const userId = makeId('u');
    const now = new Date().toISOString();
    const passwordHash = bcrypt.hashSync(body.password, 8);
    const fullName = body.fullName.trim();
    const initials = makeInitials(fullName);
    const postNumber = body.role === 'NURSE' ? Number(body.postNumber || 1) : body.role === 'PATIENT' ? 1 : null;
    const wardNumber = body.role === 'PATIENT' ? (body.wardNumber?.trim() || '101') : null;
    const omsPolicy = body.role === 'PATIENT' ? (body.omsPolicy?.trim() || '0000 •••• •••• 0001') : null;

    ctx.execute(
      `INSERT INTO users (id, role, login, password_hash, full_name, initials, institution_id, institution_name, department, post_number, ward_number, oms_policy, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        body.role,
        loginNorm,
        passwordHash,
        fullName,
        initials,
        inst.id,
        inst.shortName,
        body.department.trim(),
        postNumber,
        wardNumber,
        omsPolicy,
        now,
      ],
    );

    let defaultCaseId: string | undefined;
    if (body.role === 'PATIENT') {
      const doctorRow =
        ctx.queryOne<{ id: string }>(
          `SELECT id FROM users WHERE role = 'DOCTOR' AND institution_id = ? LIMIT 1`,
          [inst.id],
        ) ||
        ctx.queryOne<{ id: string }>(`SELECT id FROM users WHERE role = 'DOCTOR' LIMIT 1`);
      const doctorId = doctorRow?.id || 'u-doctor-1';

      const todayKey = formatLocalDateKey(new Date());
      const endKey = shiftDateKey(todayKey, 7);
      defaultCaseId = makeId('case');
      ctx.execute(
        `INSERT INTO hospital_cases (id, patient_id, doctor_id, patient_age, institution_id, institution_name, department, ward_number, post_number, diagnosis, status_label, status_variant, regimen, treatment_day, treatment_start_date, treatment_end_date, case_status, next_highlight, admitted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`,
        [
          defaultCaseId,
          userId,
          doctorId,
          Number(body.patientAge || 35),
          inst.id,
          inst.shortName,
          body.department.trim(),
          wardNumber || '101',
          postNumber || 1,
          body.diagnosis?.trim() || 'Первичное стационарное обследование',
          'Поступление (1-й день)',
          'info',
          'Палатный',
          1,
          todayKey,
          endKey,
          null,
          now,
        ],
      );
    }

    const userRow = getUserRowById(userId)!;
    const user = toUserProfile(userRow);
    return res.status(201).json({
      token: signAuthToken(user),
      user,
      defaultCaseId,
    });
  });

  // Auth: standard login
  router.post('/auth/login', (req, res) => {
    const { role, login, password } = req.body as LoginRequest;
    if (!login || !password) {
      return res.status(400).json({ error: 'Введите логин и пароль' });
    }
    const row = ctx.queryOne<UserRow>(
      'SELECT * FROM users WHERE login = ? AND (? IS NULL OR role = ?)',
      [login.trim(), role ?? null, role ?? null],
    );
    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      return res.status(401).json({ error: 'Неверный логин, роль или пароль' });
    }
    const user = toUserProfile(row);
    return res.json({
      token: signAuthToken(user),
      user,
      defaultCaseId: getDefaultCaseId(user),
    });
  });

  // Auth: demo role switch (as shown on Screen SET)
  router.post('/auth/demo-login', (req, res) => {
    const { role } = req.body as DemoLoginRequest;
    const row = ctx.queryOne<UserRow>('SELECT * FROM users WHERE role = ? LIMIT 1', [role]);
    if (!row) {
      return res.status(404).json({ error: 'Демо-пользователь не найден' });
    }
    const user = toUserProfile(row);
    return res.json({
      token: signAuthToken(user),
      user,
      defaultCaseId: getDefaultCaseId(user),
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    res.json({ user, defaultCaseId: getDefaultCaseId(user) });
  });

  // Cases list
  router.get('/cases', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const ward = typeof req.query.ward === 'string' ? req.query.ward : undefined;
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let sql = `
      SELECT hc.*,
             p.full_name AS patient_name,
             d.full_name AS doctor_name,
             (SELECT COUNT(*) FROM medical_documents md WHERE md.case_id = hc.id) AS document_count
      FROM hospital_cases hc
      JOIN users p ON p.id = hc.patient_id
      JOIN users d ON d.id = hc.doctor_id
      WHERE 1 = 1
    `;
    const params: (string | number)[] = [];

    if (user.role === 'PATIENT') {
      sql += ' AND hc.patient_id = ?';
      params.push(user.id);
    } else {
      sql += ` AND hc.institution_id = ? AND hc.case_status = 'ACTIVE'`;
      params.push(user.institutionId);
      if (user.role === 'NURSE' && user.postNumber) {
        sql += ' AND hc.post_number = ?';
        params.push(user.postNumber);
      }
    }
    if (ward && ward !== 'ALL') {
      sql += ' AND hc.ward_number = ?';
      params.push(ward);
    }
    sql += ' ORDER BY hc.admitted_at DESC, hc.ward_number ASC, p.full_name ASC';

    let cases = ctx.queryAll<Record<string, unknown>>(sql, params).map(mapCaseSummary);
    if (search) {
      cases = cases.filter(
        (c) =>
          c.patientName.toLowerCase().includes(search) ||
          c.diagnosis.toLowerCase().includes(search) ||
          c.wardNumber.toLowerCase().includes(search),
      );
    }
    res.json({ cases });
  });

  // Case detail (EMR)
  router.get('/cases/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const summary = fetchCaseSummary(req.params.id);
    if (!summary) {
      return res.status(404).json({ error: 'Медкарта не найдена' });
    }
    if (user.role === 'PATIENT' && summary.patientId !== user.id) {
      return res.status(403).json({ error: 'Нет доступа к чужой медкарте' });
    }

    const examinations = ctx
      .queryAll<Record<string, unknown>>(
        `SELECT e.*, d.full_name AS doctor_name
         FROM examinations e
         JOIN users d ON d.id = e.doctor_id
         WHERE e.case_id = ?
         ORDER BY e.examined_at DESC`,
        [summary.id],
      )
      .map(
        (r): Examination => ({
          id: String(r.id),
          caseId: String(r.case_id),
          doctorId: String(r.doctor_id),
          doctorName: String(r.doctor_name),
          complaints: String(r.complaints),
          objectiveStatus: String(r.objective_status),
          summary: String(r.summary),
          examinedAt: String(r.examined_at),
        }),
      );

    const documents = ctx
      .queryAll<Record<string, unknown>>(
        `SELECT * FROM medical_documents WHERE case_id = ? ORDER BY created_at DESC`,
        [summary.id],
      )
      .map(
        (r): MedicalDocument => ({
          id: String(r.id),
          caseId: String(r.case_id),
          title: String(r.title),
          category: String(r.category),
          fileName: String(r.file_name),
          fileSizeBytes: Number(r.file_size_bytes),
          mimeType: String(r.mime_type),
          uploadedBy: String(r.uploaded_by),
          createdAt: String(r.created_at),
        }),
      );

    const prescriptions = ctx
      .queryAll<Record<string, unknown>>(
        `SELECT pr.*,
                p.full_name AS patient_name,
                hc.ward_number,
                cb.full_name AS created_by_name,
                db.full_name AS completed_by_name
         FROM prescriptions pr
         JOIN hospital_cases hc ON hc.id = pr.case_id
         JOIN users p ON p.id = hc.patient_id
         LEFT JOIN users cb ON cb.id = pr.created_by
         LEFT JOIN users db ON db.id = pr.completed_by
         WHERE pr.case_id = ?
         ORDER BY pr.scheduled_at ASC`,
        [summary.id],
      )
      .map(
        (r): Prescription => ({
          id: String(r.id),
          caseId: String(r.case_id),
          patientName: String(r.patient_name),
          wardNumber: String(r.ward_number),
          type: r.type as Prescription['type'],
          title: String(r.title),
          instructions: String(r.instructions),
          locationOrNote: r.location_or_note ? String(r.location_or_note) : undefined,
          scheduledAt: String(r.scheduled_at),
          status: r.status as Prescription['status'],
          createdBy: String(r.created_by),
          createdByName: r.created_by_name ? String(r.created_by_name) : undefined,
          completedBy: r.completed_by ? String(r.completed_by) : undefined,
          completedByName: r.completed_by_name ? String(r.completed_by_name) : undefined,
          completedAt: r.completed_at ? String(r.completed_at) : undefined,
        }),
      );

    const detail: HospitalCaseDetail = { summary, examinations, documents, prescriptions };
    return res.json(detail);
  });

  // Doctor: add examination
  router.post(
    '/cases/:id/examinations',
    requireAuth,
    requireRole('DOCTOR'),
    (req: AuthenticatedRequest, res) => {
      const summary = fetchCaseSummary(req.params.id);
      if (!summary) return res.status(404).json({ error: 'Медкарта не найдена' });

      const { complaints, objectiveStatus, summary: examSummary } = req.body as CreateExaminationRequest;
      if (!complaints?.trim() || !objectiveStatus?.trim() || !examSummary?.trim()) {
        return res.status(400).json({ error: 'Заполните жалобы, объективный статус и заключение' });
      }

      const id = makeId('exam');
      const examinedAt = new Date().toISOString();
      ctx.execute(
        `INSERT INTO examinations (id, case_id, doctor_id, complaints, objective_status, summary, examined_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, summary.id, req.user!.id, complaints.trim(), objectiveStatus.trim(), examSummary.trim(), examinedAt],
      );

      const exam: Examination = {
        id,
        caseId: summary.id,
        doctorId: req.user!.id,
        doctorName: req.user!.fullName,
        complaints: complaints.trim(),
        objectiveStatus: objectiveStatus.trim(),
        summary: examSummary.trim(),
        examinedAt,
      };
      io.emit(SOCKET_EVENTS.CASE_UPDATED, { caseId: summary.id });
      return res.status(201).json({ examination: exam });
    },
  );

  // Doctor: update examination
  router.patch(
    '/examinations/:id',
    requireAuth,
    requireRole('DOCTOR'),
    (req: AuthenticatedRequest, res) => {
      const existing = ctx.queryOne<Record<string, unknown>>(
        'SELECT * FROM examinations WHERE id = ?',
        [req.params.id],
      );
      if (!existing) return res.status(404).json({ error: 'Осмотр не найден' });

      const body = req.body as UpdateExaminationRequest;
      const complaints = body.complaints?.trim() ?? String(existing.complaints);
      const objectiveStatus = body.objectiveStatus?.trim() ?? String(existing.objective_status);
      const summary = body.summary?.trim() ?? String(existing.summary);

      ctx.execute(
        `UPDATE examinations SET complaints = ?, objective_status = ?, summary = ? WHERE id = ?`,
        [complaints, objectiveStatus, summary, req.params.id],
      );
      io.emit(SOCKET_EVENTS.CASE_UPDATED, { caseId: String(existing.case_id) });
      return res.json({
        examination: {
          id: String(existing.id),
          caseId: String(existing.case_id),
          doctorId: String(existing.doctor_id),
          doctorName: req.user!.fullName,
          complaints,
          objectiveStatus,
          summary,
          examinedAt: String(existing.examined_at),
        },
      });
    },
  );

  // Doctor: upload PDF document (up to 20MB)
  router.post(
    '/cases/:id/documents',
    requireAuth,
    requireRole('DOCTOR'),
    upload.single('file'),
    (req: AuthenticatedRequest, res) => {
      const summary = fetchCaseSummary(req.params.id);
      if (!summary) return res.status(404).json({ error: 'Медкарта не найдена' });
      if (!req.file) return res.status(400).json({ error: 'PDF-файл не передан' });

      const title =
        typeof req.body.title === 'string' && req.body.title.trim()
          ? req.body.title.trim()
          : req.file.originalname.replace(/\.pdf$/i, '');
      const category =
        typeof req.body.category === 'string' && req.body.category.trim()
          ? req.body.category.trim()
          : req.user!.fullName;
      const id = makeId('doc');
      const createdAt = new Date().toISOString();

      ctx.execute(
        `INSERT INTO medical_documents (id, case_id, uploaded_by, title, category, file_name, file_size_bytes, mime_type, storage_path, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          summary.id,
          req.user!.id,
          title,
          category,
          req.file.originalname,
          req.file.size,
          req.file.mimetype || 'application/pdf',
          req.file.path,
          createdAt,
        ],
      );

      const document: MedicalDocument = {
        id,
        caseId: summary.id,
        title,
        category,
        fileName: req.file.originalname,
        fileSizeBytes: req.file.size,
        mimeType: req.file.mimetype || 'application/pdf',
        uploadedBy: req.user!.id,
        createdAt,
      };
      io.emit(SOCKET_EVENTS.CASE_UPDATED, { caseId: summary.id });
      return res.status(201).json({ document });
    },
  );

  // Download/view PDF document
  router.get('/documents/:docId/file', requireAuth, (req: AuthenticatedRequest, res) => {
    const doc = ctx.queryOne<Record<string, unknown>>(
      `SELECT md.*, hc.patient_id
       FROM medical_documents md
       JOIN hospital_cases hc ON hc.id = md.case_id
       WHERE md.id = ?`,
      [req.params.docId],
    );
    if (!doc) return res.status(404).json({ error: 'Документ не найден' });
    if (req.user!.role === 'PATIENT' && String(doc.patient_id) !== req.user!.id) {
      return res.status(403).json({ error: 'Нет доступа к чужому документу' });
    }
    const filePath = path.resolve(String(doc.storage_path));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Файл отсутствует на сервере' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(String(doc.file_name))}"`);
    return res.sendFile(filePath);
  });

  // Schedule across cases (by role)
  router.get('/schedule', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const dateParam = typeof req.query.date === 'string' ? req.query.date : undefined;
    const wardParam = typeof req.query.ward === 'string' ? req.query.ward : undefined;

    let sql = `
      SELECT pr.*,
             p.full_name AS patient_name,
             hc.ward_number,
             hc.patient_id,
             hc.post_number,
             cb.full_name AS created_by_name,
             db.full_name AS completed_by_name
      FROM prescriptions pr
      JOIN hospital_cases hc ON hc.id = pr.case_id
      JOIN users p ON p.id = hc.patient_id
      LEFT JOIN users cb ON cb.id = pr.created_by
      LEFT JOIN users db ON db.id = pr.completed_by
      WHERE 1 = 1
    `;
    const params: (string | number)[] = [];

    if (user.role === 'PATIENT') {
      sql += ` AND hc.patient_id = ? AND hc.case_status = 'ACTIVE'`;
      params.push(user.id);
    } else {
      sql += ` AND hc.institution_id = ? AND hc.case_status = 'ACTIVE'`;
      params.push(user.institutionId);
      if (user.role === 'NURSE' && user.postNumber) {
        sql += ' AND hc.post_number = ?';
        params.push(user.postNumber);
      }
    }

    if (wardParam && wardParam !== 'ALL') {
      sql += ' AND hc.ward_number = ?';
      params.push(wardParam);
    }
    sql += ' ORDER BY pr.scheduled_at ASC';

    let items = ctx.queryAll<Record<string, unknown>>(sql, params).map(
      (r): Prescription => ({
        id: String(r.id),
        caseId: String(r.case_id),
        patientName: String(r.patient_name),
        wardNumber: String(r.ward_number),
        type: r.type as Prescription['type'],
        title: String(r.title),
        instructions: String(r.instructions),
        locationOrNote: r.location_or_note ? String(r.location_or_note) : undefined,
        scheduledAt: String(r.scheduled_at),
        status: r.status as Prescription['status'],
        createdBy: String(r.created_by),
        createdByName: r.created_by_name ? String(r.created_by_name) : undefined,
        completedBy: r.completed_by ? String(r.completed_by) : undefined,
        completedByName: r.completed_by_name ? String(r.completed_by_name) : undefined,
        completedAt: r.completed_at ? String(r.completed_at) : undefined,
      }),
    );

    if (dateParam) {
      const targetDay = dateParam.slice(0, 10);
      const tzOffset =
        typeof req.query.tzOffset === 'string' && !Number.isNaN(Number(req.query.tzOffset))
          ? Number(req.query.tzOffset)
          : new Date().getTimezoneOffset();
      items = items.filter((item) => formatDateKeyWithOffset(item.scheduledAt, tzOffset) === targetDay);
    }

    items.sort(
      (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );

    res.json({ items });
  });

  // Doctor & Nurse: create prescription/procedure/exam/surgery
  router.post(
    '/cases/:id/prescriptions',
    requireAuth,
    requireRole('DOCTOR', 'NURSE'),
    (req: AuthenticatedRequest, res) => {
      const summary = fetchCaseSummary(req.params.id);
      if (!summary) return res.status(404).json({ error: 'Медкарта не найдена' });

      const body = req.body as CreatePrescriptionRequest;
      if (!body.type || !body.title?.trim() || !body.instructions?.trim() || !body.scheduledAt) {
        return res.status(400).json({ error: 'Заполните тип, название, описание и время' });
      }
      if (Number.isNaN(Date.parse(body.scheduledAt))) {
        return res.status(400).json({ error: 'Некорректные дата или время назначения' });
      }
      if (req.user!.role === 'NURSE' && (body.type === 'SURGERY' || body.type === 'EXAM')) {
        return res.status(403).json({ error: 'Медсестра может назначать только процедуры и лекарства' });
      }

      const id = makeId('rx');
      ctx.execute(
        `INSERT INTO prescriptions (id, case_id, type, title, instructions, location_or_note, scheduled_at, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
        [
          id,
          summary.id,
          body.type,
          body.title.trim(),
          body.instructions.trim(),
          body.locationOrNote?.trim() || null,
          body.scheduledAt,
          req.user!.id,
        ],
      );

      const prescription: Prescription = {
        id,
        caseId: summary.id,
        patientName: summary.patientName,
        wardNumber: summary.wardNumber,
        type: body.type,
        title: body.title.trim(),
        instructions: body.instructions.trim(),
        locationOrNote: body.locationOrNote?.trim() || undefined,
        scheduledAt: body.scheduledAt,
        status: 'PENDING',
        createdBy: req.user!.id,
        createdByName: req.user!.fullName,
      };
      io.emit(SOCKET_EVENTS.SCHEDULE_UPDATED, { caseId: summary.id });
      return res.status(201).json({ prescription });
    },
  );

  // Doctor & Nurse: create periodic/course prescriptions across date range and times
  router.post(
    '/cases/:id/prescriptions/batch',
    requireAuth,
    requireRole('DOCTOR', 'NURSE'),
    (req: AuthenticatedRequest, res) => {
      const summary = fetchCaseSummary(req.params.id);
      if (!summary) return res.status(404).json({ error: 'Медкарта не найдена' });

      const body = req.body as CreatePrescriptionBatchRequest;
      if (!body.type || !body.title?.trim() || !body.instructions?.trim()) {
        return res.status(400).json({ error: 'Заполните тип, название и инструкции' });
      }
      if (req.user!.role === 'NURSE' && (body.type === 'SURGERY' || body.type === 'EXAM')) {
        return res.status(403).json({ error: 'Медсестра может назначать только процедуры и лекарства' });
      }
      if (!Array.isArray(body.times) || body.times.length === 0) {
        return res.status(400).json({ error: 'Укажите хотя бы одно время приёма (ЧЧ:ММ)' });
      }

      const parsedTimes = body.times.map((t) => ({ raw: t, parsed: parseStrictTimeHHMM(t) }));
      const invalidTime = parsedTimes.find((t) => !t.parsed);
      if (invalidTime) {
        return res.status(400).json({
          error: `Некорректное время "${invalidTime.raw}". Допустимый диапазон: 00:00 – 23:59`,
        });
      }

      const dateKeys = enumerateDateKeys(body.startDate, body.endDate);
      if (dateKeys.length === 0) {
        return res.status(400).json({
          error: 'Некорректный период дат (дата окончания должна быть не раньше даты начала)',
        });
      }
      if (dateKeys.length > 60 || dateKeys.length * parsedTimes.length > 180) {
        return res.status(400).json({ error: 'Слишком длинный курс (максимум 60 дней / 180 записей)' });
      }

      const tzOffset =
        typeof body.tzOffsetMinutes === 'number' && !Number.isNaN(body.tzOffsetMinutes)
          ? body.tzOffsetMinutes
          : new Date().getTimezoneOffset();

      const created: Prescription[] = [];
      for (const dateKey of dateKeys) {
        for (const { parsed } of parsedTimes) {
          const scheduledAt = buildLocalIsoTimestamp(
            dateKey,
            parsed!.hours,
            parsed!.minutes,
            tzOffset,
          );
          const id = makeId('rx');
          ctx.execute(
            `INSERT INTO prescriptions (id, case_id, type, title, instructions, location_or_note, scheduled_at, status, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
            [
              id,
              summary.id,
              body.type,
              body.title.trim(),
              body.instructions.trim(),
              body.locationOrNote?.trim() || null,
              scheduledAt,
              req.user!.id,
            ],
          );
          created.push({
            id,
            caseId: summary.id,
            patientName: summary.patientName,
            wardNumber: summary.wardNumber,
            type: body.type,
            title: body.title.trim(),
            instructions: body.instructions.trim(),
            locationOrNote: body.locationOrNote?.trim() || undefined,
            scheduledAt,
            status: 'PENDING',
            createdBy: req.user!.id,
            createdByName: req.user!.fullName,
          });
        }
      }

      created.sort(
        (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
      );
      io.emit(SOCKET_EVENTS.SCHEDULE_UPDATED, { caseId: summary.id });
      return res.status(201).json({ prescriptions: created });
    },
  );

  // Update prescription status (Nurse marks completed/pending; Doctor can cancel)
  router.patch(
    '/prescriptions/:id/status',
    requireAuth,
    requireRole('DOCTOR', 'NURSE'),
    (req: AuthenticatedRequest, res) => {
      const existing = ctx.queryOne<Record<string, unknown>>(
        'SELECT * FROM prescriptions WHERE id = ?',
        [req.params.id],
      );
      if (!existing) return res.status(404).json({ error: 'Назначение не найдено' });

      const { status } = req.body as UpdatePrescriptionStatusRequest;
      if (!['PENDING', 'DONE', 'CANCELLED'].includes(status)) {
        return res.status(400).json({ error: 'Некорректный статус' });
      }
      const completedBy = status === 'DONE' ? req.user!.id : null;
      const completedAt = status === 'DONE' ? new Date().toISOString() : null;

      ctx.execute(
        'UPDATE prescriptions SET status = ?, completed_by = ?, completed_at = ? WHERE id = ?',
        [status, completedBy, completedAt, req.params.id],
      );
      io.emit(SOCKET_EVENTS.SCHEDULE_UPDATED, { caseId: String(existing.case_id) });
      return res.json({
        id: req.params.id,
        status,
        completedBy: completedBy ?? undefined,
        completedByName: status === 'DONE' ? req.user!.fullName : undefined,
        completedAt: completedAt ?? undefined,
      });
    },
  );

  // SOS: list alerts
  router.get('/sos', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    let sql = `
      SELECT s.*,
             p.full_name AS patient_name,
             hc.patient_age,
             hc.diagnosis,
             d.full_name AS doctor_name,
             a.full_name AS accepted_by_name
      FROM sos_alerts s
      JOIN users p ON p.id = s.patient_id
      JOIN hospital_cases hc ON hc.id = s.case_id
      JOIN users d ON d.id = hc.doctor_id
      LEFT JOIN users a ON a.id = s.accepted_by
      WHERE 1 = 1
    `;
    const params: (string | number)[] = [];
    if (user.role === 'PATIENT') {
      sql += ' AND s.patient_id = ?';
      params.push(user.id);
    } else {
      sql += ' AND hc.institution_id = ?';
      params.push(user.institutionId);
      if (user.role === 'NURSE' && user.postNumber) {
        sql += ' AND s.post_number = ?';
        params.push(user.postNumber);
      }
    }
    sql += ' ORDER BY s.created_at DESC LIMIT 30';

    const alerts: SosAlert[] = ctx.queryAll<Record<string, unknown>>(sql, params).map((row) => ({
      id: String(row.id),
      caseId: String(row.case_id),
      patientId: String(row.patient_id),
      patientName: String(row.patient_name),
      patientAge: Number(row.patient_age),
      wardNumber: String(row.ward_number),
      postNumber: Number(row.post_number),
      diagnosis: String(row.diagnosis),
      doctorName: String(row.doctor_name),
      status: row.status as SosAlert['status'],
      createdAt: String(row.created_at),
      acceptedBy: row.accepted_by ? String(row.accepted_by) : undefined,
      acceptedByName: row.accepted_by_name ? String(row.accepted_by_name) : undefined,
      acceptedAt: row.accepted_at ? String(row.accepted_at) : undefined,
    }));

    res.json({ alerts });
  });

  // SOS: patient triggers emergency alert
  router.post('/sos', requireAuth, requireRole('PATIENT'), (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as CreateSosRequest;
    const caseRow = body.caseId
      ? ctx.queryOne<Record<string, unknown>>(
          'SELECT * FROM hospital_cases WHERE id = ? AND patient_id = ?',
          [body.caseId, req.user!.id],
        )
      : ctx.queryOne<Record<string, unknown>>(
          'SELECT * FROM hospital_cases WHERE patient_id = ? LIMIT 1',
          [req.user!.id],
        );

    if (!caseRow) {
      return res.status(404).json({ error: 'Активная госпитализация не найдена' });
    }

    const existingActive = ctx.queryOne<{ id: string }>(
      `SELECT id FROM sos_alerts WHERE case_id = ? AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 1`,
      [String(caseRow.id)],
    );
    if (existingActive) {
      return res.status(200).json({ alert: fetchSosById(existingActive.id)! });
    }

    const id = makeId('sos');
    const createdAt = new Date().toISOString();
    ctx.execute(
      `INSERT INTO sos_alerts (id, case_id, patient_id, ward_number, post_number, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?)`,
      [id, String(caseRow.id), req.user!.id, String(caseRow.ward_number), Number(caseRow.post_number), createdAt],
    );

    const alert = fetchSosById(id)!;
    io.emit(SOCKET_EVENTS.SOS_CREATED, alert);
    return res.status(201).json({ alert });
  });

  // SOS: nurse/doctor accepts call
  router.patch(
    '/sos/:id/accept',
    requireAuth,
    requireRole('NURSE', 'DOCTOR'),
    (req: AuthenticatedRequest, res) => {
      const existing = ctx.queryOne<Record<string, unknown>>(
        'SELECT * FROM sos_alerts WHERE id = ?',
        [req.params.id],
      );
      if (!existing) return res.status(404).json({ error: 'Вызов SOS не найден' });

      const acceptedAt = new Date().toISOString();
      ctx.execute(
        `UPDATE sos_alerts SET status = 'ACCEPTED', accepted_by = ?, accepted_at = ? WHERE id = ?`,
        [req.user!.id, acceptedAt, req.params.id],
      );

      const alert = fetchSosById(req.params.id)!;
      io.emit(SOCKET_EVENTS.SOS_ACCEPTED, alert);
      return res.json({ alert });
    },
  );

  // Doctor: set or update patient's treatment start & end dates
  router.patch(
    '/cases/:id/treatment-term',
    requireAuth,
    requireRole('DOCTOR'),
    (req: AuthenticatedRequest, res) => {
      const summary = fetchCaseSummary(req.params.id);
      if (!summary) return res.status(404).json({ error: 'Медкарта не найдена' });

      const body = req.body as UpdateTreatmentTermRequest;
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      if (
        !body.treatmentStartDate ||
        !body.treatmentEndDate ||
        !dateRe.test(body.treatmentStartDate) ||
        !dateRe.test(body.treatmentEndDate)
      ) {
        return res.status(400).json({ error: 'Укажите даты в формате ГГГГ-ММ-ДД' });
      }
      if (body.treatmentEndDate < body.treatmentStartDate) {
        return res.status(400).json({
          error: 'Дата окончания лечения не может быть раньше даты начала',
        });
      }

      const todayKey = formatLocalDateKey(new Date());
      const startMs = Date.parse(`${body.treatmentStartDate}T00:00:00Z`);
      const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
      const treatmentDay = Math.max(1, Math.floor((todayMs - startMs) / 86400000) + 1);

      ctx.execute(
        `UPDATE hospital_cases SET treatment_start_date = ?, treatment_end_date = ?, treatment_day = ? WHERE id = ?`,
        [body.treatmentStartDate, body.treatmentEndDate, treatmentDay, summary.id],
      );

      const updated = fetchCaseSummary(summary.id)!;
      io.emit(SOCKET_EVENTS.CASE_UPDATED, { caseId: summary.id });
      return res.json({ summary: updated });
    },
  );

  // Patient: re-admit to another medical institution once current treatment term has expired
  router.post(
    '/cases/readmit',
    requireAuth,
    requireRole('PATIENT'),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as ReadmitPatientRequest;
      if (!body.institutionId?.trim() || !body.department?.trim()) {
        return res.status(400).json({ error: 'Выберите новое медучреждение и отделение' });
      }
      const inst = getInstitutionById(body.institutionId.trim());
      if (!inst) {
        return res.status(400).json({ error: 'Выбранное медучреждение не найдено' });
      }

      const currentCaseRow = ctx.queryOne<Record<string, unknown>>(
        `SELECT * FROM hospital_cases WHERE patient_id = ? AND case_status = 'ACTIVE' ORDER BY admitted_at DESC LIMIT 1`,
        [req.user!.id],
      );

      const todayKey = formatLocalDateKey(new Date());
      if (
        currentCaseRow &&
        currentCaseRow.treatment_end_date &&
        !isTreatmentExpired(String(currentCaseRow.treatment_end_date), todayKey)
      ) {
        return res.status(400).json({
          error: `Текущий срок лечения ещё не истёк (действует до ${currentCaseRow.treatment_end_date}). Поступить в другое медучреждение можно после его окончания.`,
        });
      }

      ctx.execute(
        `UPDATE hospital_cases SET case_status = 'DISCHARGED' WHERE patient_id = ? AND case_status = 'ACTIVE'`,
        [req.user!.id],
      );

      const doctorRow =
        ctx.queryOne<{ id: string }>(
          `SELECT id FROM users WHERE role = 'DOCTOR' AND institution_id = ? LIMIT 1`,
          [inst.id],
        ) ||
        ctx.queryOne<{ id: string }>(`SELECT id FROM users WHERE role = 'DOCTOR' LIMIT 1`);
      const doctorId = doctorRow?.id || 'u-doctor-1';

      const wardNumber = body.wardNumber?.trim() || '101';
      const newCaseId = makeId('case');
      const now = new Date().toISOString();
      const endKey = shiftDateKey(todayKey, 7);
      const patientAge = currentCaseRow ? Number(currentCaseRow.patient_age) : 35;

      ctx.execute(
        `UPDATE users SET institution_id = ?, institution_name = ?, department = ?, ward_number = ? WHERE id = ?`,
        [inst.id, inst.shortName, body.department.trim(), wardNumber, req.user!.id],
      );

      ctx.execute(
        `INSERT INTO hospital_cases (id, patient_id, doctor_id, patient_age, institution_id, institution_name, department, ward_number, post_number, diagnosis, status_label, status_variant, regimen, treatment_day, treatment_start_date, treatment_end_date, case_status, next_highlight, admitted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`,
        [
          newCaseId,
          req.user!.id,
          doctorId,
          patientAge,
          inst.id,
          inst.shortName,
          body.department.trim(),
          wardNumber,
          1,
          body.diagnosis?.trim() || 'Поступление в стационар (первичный осмотр)',
          'Поступление (1-й день)',
          'info',
          'Палатный',
          1,
          todayKey,
          endKey,
          null,
          now,
        ],
      );

      const updatedUser = toUserProfile(getUserRowById(req.user!.id)!);
      const summary = fetchCaseSummary(newCaseId)!;
      io.emit(SOCKET_EVENTS.CASE_UPDATED, { caseId: newCaseId });

      return res.status(201).json({
        user: updatedUser,
        defaultCaseId: newCaseId,
        summary,
      });
    },
  );

  return router;
}
