import {
  CreateExaminationRequest,
  CreatePrescriptionBatchRequest,
  CreatePrescriptionRequest,
  DEFAULT_INSTITUTIONS,
  Examination,
  HospitalCaseDetail,
  HospitalCaseSummary,
  LoginRequest,
  LoginResponse,
  MedicalDocument,
  MedicalInstitution,
  Prescription,
  PrescriptionStatus,
  ReadmitPatientRequest,
  RegisterRequest,
  SosAlert,
  UpdateExaminationRequest,
  UpdateTreatmentTermRequest,
  UserProfile,
  UserRole,
  buildLocalIsoTimestamp,
  enumerateDateKeys,
  formatLocalDateKey,
  isTreatmentExpired,
  parseStrictTimeHHMM,
  shiftDateKey,
  validatePassword,
} from '@hospital/shared';
import { HospitalRealtimeHandlers, IHospitalClient, UploadPdfInput } from './client';

let localIdSeq = 0;

function makeLocalId(prefix: string): string {
  localIdSeq += 1;
  return `${prefix}-${Date.now()}-${localIdSeq}-${Math.random().toString(36).slice(2, 6)}`;
}

function todayAt(hours: number, minutes: number): string {
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

const TODAY_KEY = formatLocalDateKey(new Date());

const DEMO_USERS: Record<UserRole, UserProfile> = {
  PATIENT: {
    id: 'u-patient-1',
    role: 'PATIENT',
    login: '10482-26',
    fullName: 'Иванов Иван Иванович',
    initials: 'ИИ',
    institutionId: 'inst-1',
    institutionName: 'Стационар №1, г. Иваново',
    department: 'Пульмонология',
    wardNumber: '204',
    omsPolicy: '5482 •••• •••• 1923',
  },
  DOCTOR: {
    id: 'u-doctor-1',
    role: 'DOCTOR',
    login: 'smirnov',
    fullName: 'Д-р Смирнов А.В.',
    initials: 'СА',
    institutionId: 'inst-1',
    institutionName: 'Стационар №1, г. Иваново',
    department: 'Пульмонология',
  },
  NURSE: {
    id: 'u-nurse-1',
    role: 'NURSE',
    login: 'kovaleva',
    fullName: 'Медсестра Ковалева Е.Н.',
    initials: 'КЕ',
    institutionId: 'inst-1',
    institutionName: 'Стационар №1, г. Иваново',
    department: 'Пульмонология',
  },
};

export class LocalHospitalClient implements IHospitalClient {
  readonly mode = 'local' as const;
  private serverUrl = 'local://offline';
  private currentUser: UserProfile = DEMO_USERS.PATIENT;
  private handlers: HospitalRealtimeHandlers = {};
  private extraUsers: Array<{ user: UserProfile; password: string }> = [];

  private cases: HospitalCaseSummary[] = [
    {
      id: 'case-1',
      patientId: 'u-patient-1',
      patientName: 'Иванов Иван Иванович',
      patientAge: 45,
      institutionId: 'inst-1',
      institutionName: 'Стационар №1, г. Иваново',
      department: 'Пульмонология',
      wardNumber: '204',
      diagnosis: 'Острый правосторонний бронхит',
      statusLabel: 'Стабильный (4-й день)',
      statusVariant: 'success',
      regimen: 'Палатный',
      doctorId: 'u-doctor-1',
      doctorName: 'Д-р Смирнов А.В.',
      treatmentDay: 4,
      treatmentStartDate: shiftDateKey(TODAY_KEY, -3),
      treatmentEndDate: shiftDateKey(TODAY_KEY, 4),
      caseStatus: 'ACTIVE',
      documentCount: 3,
    },
    {
      id: 'case-2',
      patientId: 'u-patient-2',
      patientName: 'Петров Сергей Михайлович',
      patientAge: 58,
      institutionId: 'inst-1',
      institutionName: 'Стационар №1, г. Иваново',
      department: 'Пульмонология',
      wardNumber: '204',
      diagnosis: 'Внебольничная пневмония средней тяжести',
      statusLabel: 'Требует контроля SpO2',
      statusVariant: 'warning',
      regimen: 'Полупостельный',
      doctorId: 'u-doctor-1',
      doctorName: 'Д-р Смирнов А.В.',
      treatmentDay: 3,
      treatmentStartDate: shiftDateKey(TODAY_KEY, -2),
      treatmentEndDate: shiftDateKey(TODAY_KEY, 7),
      caseStatus: 'ACTIVE',
      documentCount: 1,
      nextHighlight: 'Назначена бронхоскопия на сегодня в 11:30',
    },
    {
      id: 'case-3',
      patientId: 'u-patient-3',
      patientName: 'Сидорова Анна Павловна',
      patientAge: 62,
      institutionId: 'inst-1',
      institutionName: 'Стационар №1, г. Иваново',
      department: 'Пульмонология',
      wardNumber: '201',
      diagnosis: 'Бронхиальная астма, фаза обострения',
      statusLabel: 'Кислородная поддержка',
      statusVariant: 'info',
      regimen: 'Палатный',
      doctorId: 'u-doctor-1',
      doctorName: 'Д-р Смирнов А.В.',
      treatmentDay: 5,
      treatmentStartDate: shiftDateKey(TODAY_KEY, -4),
      treatmentEndDate: shiftDateKey(TODAY_KEY, 5),
      caseStatus: 'ACTIVE',
      documentCount: 1,
      nextHighlight: 'Динамика после ингаляций положительная',
    },
  ];

  private examinations: Examination[] = [
    {
      id: 'exam-1',
      caseId: 'case-1',
      doctorId: 'u-doctor-1',
      doctorName: 'Д-р Смирнов А.В.',
      complaints: 'Жалобы на сухой кашель уменьшились.',
      objectiveStatus: 'Дыхание везикулярное, сухих хрипов нет. SpO2 98%.',
      summary: 'Динамика положительная, режим палатный.',
      examinedAt: todayAt(10, 30),
    },
  ];

  private documents: MedicalDocument[] = [
    {
      id: 'doc-1',
      caseId: 'case-1',
      title: 'Осмотр пульмонолога',
      category: 'Смирнов А.В.',
      fileName: 'Protokol_osmotra_pulmonolog.pdf',
      fileSizeBytes: 1468006,
      mimeType: 'application/pdf',
      uploadedBy: 'u-doctor-1',
      createdAt: todayAt(10, 0),
    },
    {
      id: 'doc-2',
      caseId: 'case-1',
      title: 'Рентгенография легких (ОГК)',
      category: 'Лучевая диагн.',
      fileName: 'Rentgen_OGK_14102026.pdf',
      fileSizeBytes: 3984588,
      mimeType: 'application/pdf',
      uploadedBy: 'u-doctor-1',
      createdAt: todayAt(9, 15),
    },
    {
      id: 'doc-3',
      caseId: 'case-1',
      title: 'Развернутый анализ крови (ОАК)',
      category: 'КДЛ',
      fileName: 'OAK_analiz_14102026.pdf',
      fileSizeBytes: 870400,
      mimeType: 'application/pdf',
      uploadedBy: 'u-doctor-1',
      createdAt: todayAt(8, 0),
    },
  ];

  private prescriptions: Prescription[] = [
    {
      id: 'rx-1',
      caseId: 'case-1',
      patientName: 'Иванов Иван Иванович',
      wardNumber: '204',
      type: 'MEDICATION',
      title: 'Амоксиклав 1000 мг',
      instructions: '1 таб. после еды • перорально',
      locationOrNote: 'Врач: Смирнов А.В.',
      scheduledAt: todayAt(8, 30),
      status: 'DONE',
      createdBy: 'u-nurse-1',
      completedBy: 'u-nurse-1',
      completedByName: 'Медсестра Ковалева Е.Н.',
      completedAt: todayAt(8, 32),
    },
    {
      id: 'rx-2',
      caseId: 'case-1',
      patientName: 'Иванов Иван Иванович',
      wardNumber: '204',
      type: 'PROCEDURE',
      title: 'Ингаляции небулайзером',
      instructions: 'Амброксол + физраствор',
      locationOrNote: 'Кабинет 312 • 3 этаж (физио)',
      scheduledAt: todayAt(11, 0),
      status: 'DONE',
      createdBy: 'u-nurse-1',
      completedBy: 'u-nurse-1',
      completedAt: todayAt(11, 10),
    },
    {
      id: 'rx-3',
      caseId: 'case-1',
      patientName: 'Иванов Иван Иванович',
      wardNumber: '204',
      type: 'MEDICATION',
      title: 'Амброксол 30 мг',
      instructions: '1 таб. перед едой • муколитик',
      locationOrNote: 'Врач: Смирнов А.В.',
      scheduledAt: todayAt(14, 0),
      status: 'PENDING',
      createdBy: 'u-nurse-1',
    },
    {
      id: 'rx-4',
      caseId: 'case-1',
      patientName: 'Иванов Иван Иванович',
      wardNumber: '204',
      type: 'EXAM',
      title: 'Спирометрия (ФВД)',
      instructions: 'Функция внешнего дыхания',
      locationOrNote: 'Кабинет 208 • 2 этаж (ФД)',
      scheduledAt: todayAt(15, 30),
      status: 'PENDING',
      createdBy: 'u-doctor-1',
    },
    {
      id: 'rx-5',
      caseId: 'case-1',
      patientName: 'Иванов Иван Иванович',
      wardNumber: '204',
      type: 'MEDICATION',
      title: 'Амоксиклав 1000 мг',
      instructions: '1 таб. после еды • перорально',
      locationOrNote: 'Вечерний приём',
      scheduledAt: todayAt(20, 30),
      status: 'PENDING',
      createdBy: 'u-nurse-1',
    },
  ];

  private sosAlerts: SosAlert[] = [];

  setServerUrl(url: string): void {
    this.serverUrl = url;
  }

  getServerUrl(): string {
    return this.serverUrl;
  }

  setToken(_token: string | null): void {}

  async getInstitutions(): Promise<MedicalInstitution[]> {
    return DEFAULT_INSTITUTIONS;
  }

  async login(req: LoginRequest): Promise<LoginResponse> {
    const custom = this.extraUsers.find(
      (e) => e.user.login === req.login.trim() && e.user.role === req.role,
    );
    if (custom) {
      if (custom.password !== req.password) {
        throw new Error('Неверный пароль');
      }
      this.currentUser = custom.user;
      const activeCase = this.cases.find(
        (c) => c.patientId === custom.user.id && c.caseStatus === 'ACTIVE',
      );
      return {
        token: `local-${custom.user.id}`,
        user: custom.user,
        defaultCaseId: activeCase?.id,
      };
    }
    return this.demoLogin(req.role);
  }

  async register(req: RegisterRequest): Promise<LoginResponse> {
    if (!req.login.trim() || !req.password || !req.fullName.trim()) {
      throw new Error('Заполните ФИО, логин и пароль');
    }
    const pwdError = validatePassword(req.password, req.login);
    if (pwdError) {
      throw new Error(pwdError);
    }
    const inst =
      DEFAULT_INSTITUTIONS.find((i) => i.id === req.institutionId) || DEFAULT_INSTITUTIONS[0];
    const parts = req.fullName.trim().split(/\s+/);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : req.fullName.trim().slice(0, 2).toUpperCase();

    const userId = makeLocalId('u');
    const newUser: UserProfile = {
      id: userId,
      role: req.role,
      login: req.login.trim(),
      fullName: req.fullName.trim(),
      initials,
      institutionId: inst.id,
      institutionName: inst.shortName,
      department: req.department.trim() || inst.departments[0],
      wardNumber: req.role === 'PATIENT' ? (req.wardNumber?.trim() || '101') : undefined,
      omsPolicy: req.role === 'PATIENT' ? (req.omsPolicy?.trim() || '0000 •••• •••• 0001') : undefined,
    };
    this.extraUsers.push({ user: newUser, password: req.password });
    this.currentUser = newUser;

    let defaultCaseId: string | undefined;
    if (req.role === 'PATIENT') {
      const todayKey = formatLocalDateKey(new Date());
      defaultCaseId = makeLocalId('case');
      this.cases = [
        {
          id: defaultCaseId,
          patientId: userId,
          patientName: newUser.fullName,
          patientAge: Number(req.patientAge || 35),
          institutionId: inst.id,
          institutionName: inst.shortName,
          department: newUser.department,
          wardNumber: newUser.wardNumber || '101',
          diagnosis: req.diagnosis?.trim() || 'Первичное стационарное обследование',
          statusLabel: 'Поступление (1-й день)',
          statusVariant: 'info',
          regimen: 'Палатный',
          doctorId: 'u-doctor-1',
          doctorName: 'Д-р Смирнов А.В.',
          treatmentDay: 1,
          treatmentStartDate: todayKey,
          treatmentEndDate: shiftDateKey(todayKey, 7),
          caseStatus: 'ACTIVE',
          documentCount: 0,
        },
        ...this.cases,
      ];
    }

    return { token: `local-${userId}`, user: newUser, defaultCaseId };
  }

  async demoLogin(role: UserRole): Promise<LoginResponse> {
    this.currentUser = DEMO_USERS[role];
    const activeCase =
      role === 'PATIENT'
        ? this.cases.find((c) => c.patientId === this.currentUser.id && c.caseStatus === 'ACTIVE')
        : undefined;
    return {
      token: `local-demo-${role}`,
      user: this.currentUser,
      defaultCaseId: activeCase?.id ?? (role === 'PATIENT' ? 'case-1' : undefined),
    };
  }

  async getCases(params?: { ward?: string; q?: string }): Promise<HospitalCaseSummary[]> {
    let list = [...this.cases];
    if (this.currentUser.role === 'PATIENT') {
      list = list.filter((c) => c.patientId === this.currentUser.id);
    } else {
      list = list.filter(
        (c) => c.institutionId === this.currentUser.institutionId && c.caseStatus === 'ACTIVE',
      );
    }
    if (params?.ward && params.ward !== 'ALL') {
      list = list.filter((c) => c.wardNumber === params.ward);
    }
    if (params?.q?.trim()) {
      const q = params.q.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.patientName.toLowerCase().includes(q) ||
          c.diagnosis.toLowerCase().includes(q) ||
          c.wardNumber.includes(q),
      );
    }
    return list;
  }

  async updateTreatmentTerm(
    caseId: string,
    req: UpdateTreatmentTermRequest,
  ): Promise<HospitalCaseSummary> {
    if (req.treatmentEndDate < req.treatmentStartDate) {
      throw new Error('Дата окончания не может быть раньше даты начала');
    }
    const todayKey = formatLocalDateKey(new Date());
    const startMs = Date.parse(`${req.treatmentStartDate}T00:00:00Z`);
    const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
    const treatmentDay = Math.max(1, Math.floor((todayMs - startMs) / 86400000) + 1);

    let updated: HospitalCaseSummary | undefined;
    this.cases = this.cases.map((c) => {
      if (c.id !== caseId) return c;
      updated = {
        ...c,
        treatmentStartDate: req.treatmentStartDate,
        treatmentEndDate: req.treatmentEndDate,
        treatmentDay,
      };
      return updated;
    });
    if (!updated) throw new Error('Медкарта не найдена');
    this.handlers.onCaseUpdated?.(caseId);
    return updated;
  }

  async readmitPatient(req: ReadmitPatientRequest): Promise<{
    user: UserProfile;
    defaultCaseId: string;
    summary: HospitalCaseSummary;
  }> {
    const todayKey = formatLocalDateKey(new Date());
    const active = this.cases.find(
      (c) => c.patientId === this.currentUser.id && c.caseStatus === 'ACTIVE',
    );
    if (active && !isTreatmentExpired(active.treatmentEndDate, todayKey)) {
      throw new Error(`Срок лечения ещё не истёк (до ${active.treatmentEndDate})`);
    }
    const inst =
      DEFAULT_INSTITUTIONS.find((i) => i.id === req.institutionId) || DEFAULT_INSTITUTIONS[0];

    this.cases = this.cases.map((c) =>
      c.patientId === this.currentUser.id && c.caseStatus === 'ACTIVE'
        ? { ...c, caseStatus: 'DISCHARGED' }
        : c,
    );

    const wardNumber = req.wardNumber?.trim() || '101';
    const newCase: HospitalCaseSummary = {
      id: makeLocalId('case'),
      patientId: this.currentUser.id,
      patientName: this.currentUser.fullName,
      patientAge: active?.patientAge ?? 45,
      institutionId: inst.id,
      institutionName: inst.shortName,
      department: req.department.trim() || inst.departments[0],
      wardNumber,
      diagnosis: req.diagnosis?.trim() || 'Поступление в стационар (первичный осмотр)',
      statusLabel: 'Поступление (1-й день)',
      statusVariant: 'info',
      regimen: 'Палатный',
      doctorId: 'u-doctor-1',
      doctorName: 'Д-р Смирнов А.В.',
      treatmentDay: 1,
      treatmentStartDate: todayKey,
      treatmentEndDate: shiftDateKey(todayKey, 7),
      caseStatus: 'ACTIVE',
      documentCount: 0,
    };
    this.cases = [newCase, ...this.cases];
    this.currentUser = {
      ...this.currentUser,
      institutionId: inst.id,
      institutionName: inst.shortName,
      department: newCase.department,
      wardNumber,
    };
    this.handlers.onCaseUpdated?.(newCase.id);
    return {
      user: this.currentUser,
      defaultCaseId: newCase.id,
      summary: newCase,
    };
  }

  async getCaseDetail(caseId: string): Promise<HospitalCaseDetail> {
    const summary = this.cases.find((c) => c.id === caseId);
    if (!summary) throw new Error('Медкарта не найдена');
    return {
      summary: {
        ...summary,
        documentCount: this.documents.filter((d) => d.caseId === caseId).length,
      },
      examinations: this.examinations.filter((e) => e.caseId === caseId),
      documents: this.documents.filter((d) => d.caseId === caseId),
      prescriptions: this.prescriptions
        .filter((p) => p.caseId === caseId)
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    };
  }

  async createExamination(
    caseId: string,
    req: CreateExaminationRequest,
  ): Promise<Examination> {
    const exam: Examination = {
      id: makeLocalId('exam'),
      caseId,
      doctorId: this.currentUser.id,
      doctorName: this.currentUser.fullName,
      complaints: req.complaints,
      objectiveStatus: req.objectiveStatus,
      summary: req.summary,
      examinedAt: new Date().toISOString(),
    };
    this.examinations = [exam, ...this.examinations];
    this.handlers.onCaseUpdated?.(caseId);
    return exam;
  }

  async updateExamination(
    examId: string,
    req: UpdateExaminationRequest,
  ): Promise<Examination> {
    const idx = this.examinations.findIndex((e) => e.id === examId);
    if (idx < 0) throw new Error('Осмотр не найден');
    const updated = { ...this.examinations[idx], ...req };
    this.examinations[idx] = updated;
    this.handlers.onCaseUpdated?.(updated.caseId);
    return updated;
  }

  async uploadDocument(caseId: string, file: UploadPdfInput): Promise<MedicalDocument> {
    const doc: MedicalDocument = {
      id: makeLocalId('doc'),
      caseId,
      title: file.title || file.name.replace(/\.pdf$/i, ''),
      category: file.category || this.currentUser.fullName,
      fileName: file.name,
      fileSizeBytes: file.sizeBytes || 1024 * 420,
      mimeType: file.mimeType || 'application/pdf',
      uploadedBy: this.currentUser.id,
      createdAt: new Date().toISOString(),
    };
    this.documents = [doc, ...this.documents];
    this.handlers.onCaseUpdated?.(caseId);
    return doc;
  }

  getDocumentViewUrl(_docId: string): string {
    return '';
  }

  async getSchedule(params?: { date?: string; ward?: string }): Promise<Prescription[]> {
    let items = [...this.prescriptions];
    if (this.currentUser.role === 'PATIENT') {
      items = items.filter((i) => i.caseId === 'case-1');
    }
    if (params?.ward && params.ward !== 'ALL') {
      items = items.filter((i) => i.wardNumber === params.ward);
    }
    if (params?.date) {
      const target = params.date.slice(0, 10);
      items = items.filter((i) => formatLocalDateKey(i.scheduledAt) === target);
    }
    return items.sort(
      (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
  }

  async createPrescription(
    caseId: string,
    req: CreatePrescriptionRequest,
  ): Promise<Prescription> {
    const trimmedInstructions = (req.instructions || '').trim();
    if (req.type === 'MEDICATION' && !trimmedInstructions) {
      throw new Error('Укажите дозировку / инструкцию для лекарства');
    }
    const targetCase = this.cases.find((c) => c.id === caseId);
    const rx: Prescription = {
      id: makeLocalId('rx'),
      caseId,
      patientName: targetCase?.patientName,
      wardNumber: targetCase?.wardNumber,
      type: req.type,
      title: req.title,
      instructions: trimmedInstructions,
      locationOrNote: req.locationOrNote,
      scheduledAt: req.scheduledAt,
      status: 'PENDING',
      createdBy: this.currentUser.id,
      createdByName: this.currentUser.fullName,
    };
    this.prescriptions = [...this.prescriptions, rx].sort(
      (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
    this.handlers.onScheduleUpdated?.(caseId);
    return rx;
  }

  async createPrescriptionsBatch(
    caseId: string,
    req: CreatePrescriptionBatchRequest,
  ): Promise<Prescription[]> {
    const trimmedInstructions = (req.instructions || '').trim();
    if (req.type === 'MEDICATION' && !trimmedInstructions) {
      throw new Error('Укажите дозировку / инструкцию для лекарства');
    }
    const parsedTimes = req.times.map((t) => ({ raw: t, parsed: parseStrictTimeHHMM(t) }));
    const invalid = parsedTimes.find((t) => !t.parsed);
    if (invalid) {
      throw new Error(`Некорректное время "${invalid.raw}". Допустимо 00:00 – 23:59`);
    }
    const dateKeys = enumerateDateKeys(req.startDate, req.endDate);
    if (dateKeys.length === 0) {
      throw new Error('Дата окончания должна быть не раньше даты начала');
    }
    if (dateKeys.length > 60 || dateKeys.length * parsedTimes.length > 180) {
      throw new Error('Слишком длинный курс (максимум 60 дней / 180 записей)');
    }

    const targetCase = this.cases.find((c) => c.id === caseId);
    const created: Prescription[] = [];
    for (const dateKey of dateKeys) {
      for (const { parsed } of parsedTimes) {
        const scheduledAt = buildLocalIsoTimestamp(dateKey, parsed!.hours, parsed!.minutes);
        created.push({
          id: makeLocalId('rx'),
          caseId,
          patientName: targetCase?.patientName,
          wardNumber: targetCase?.wardNumber,
          type: req.type,
          title: req.title.trim(),
          instructions: trimmedInstructions,
          locationOrNote: req.locationOrNote?.trim() || undefined,
          scheduledAt,
          status: 'PENDING',
          createdBy: this.currentUser.id,
          createdByName: this.currentUser.fullName,
        });
      }
    }
    this.prescriptions = [...this.prescriptions, ...created].sort(
      (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
    this.handlers.onScheduleUpdated?.(caseId);
    return created;
  }

  async updatePrescriptionStatus(id: string, status: PrescriptionStatus): Promise<void> {
    this.prescriptions = this.prescriptions.map((p) =>
      p.id === id
        ? {
            ...p,
            status,
            completedBy: status === 'DONE' ? this.currentUser.id : undefined,
            completedByName: status === 'DONE' ? this.currentUser.fullName : undefined,
            completedAt: status === 'DONE' ? new Date().toISOString() : undefined,
          }
        : p,
    );
    this.handlers.onScheduleUpdated?.('case-1');
  }

  async getSosAlerts(): Promise<SosAlert[]> {
    return [...this.sosAlerts];
  }

  async triggerSos(caseId = 'case-1'): Promise<SosAlert> {
    const c = this.cases.find((item) => item.id === caseId) || this.cases[0];
    const existing = this.sosAlerts.find((a) => a.caseId === c.id && a.status === 'ACTIVE');
    if (existing) {
      return existing;
    }
    const alert: SosAlert = {
      id: makeLocalId('sos'),
      caseId: c.id,
      patientId: c.patientId,
      patientName: c.patientName,
      patientAge: c.patientAge,
      wardNumber: c.wardNumber,
      diagnosis: c.diagnosis,
      doctorName: c.doctorName,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };
    this.sosAlerts = [alert, ...this.sosAlerts];
    this.handlers.onSosCreated?.(alert);
    return alert;
  }

  async acceptSos(sosId: string): Promise<SosAlert> {
    let updated: SosAlert | undefined;
    this.sosAlerts = this.sosAlerts.map((a) => {
      if (a.id !== sosId) return a;
      updated = {
        ...a,
        status: 'ACCEPTED',
        acceptedBy: this.currentUser.id,
        acceptedByName: this.currentUser.fullName,
        acceptedAt: new Date().toISOString(),
      };
      return updated;
    });
    if (!updated) throw new Error('Вызов SOS не найден');
    this.handlers.onSosAccepted?.(updated);
    return updated;
  }

  connectRealtime(handlers: HospitalRealtimeHandlers): () => void {
    this.handlers = handlers;
    return () => {
      this.handlers = {};
    };
  }
}
