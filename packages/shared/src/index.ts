export type UserRole = 'PATIENT' | 'DOCTOR' | 'NURSE';

export type ThemePreference = 'light' | 'dark' | 'auto';

export interface MedicalInstitution {
  id: string;
  name: string;
  shortName: string;
  city: string;
  address: string;
  departments: string[];
}

export const DEFAULT_INSTITUTIONS: MedicalInstitution[] = [
  {
    id: 'inst-1',
    name: 'ГБУЗ «Городская клиническая больница №1»',
    shortName: 'Стационар №1, г. Иваново',
    city: 'Иваново',
    address: 'ул. Парижской Коммуны, д. 5',
    departments: ['Пульмонология', 'Терапия', 'Кардиология'],
  },
  {
    id: 'inst-2',
    name: 'ОБУЗ «Ивановская областная клиническая больница»',
    shortName: 'ОКБ г. Иваново',
    city: 'Иваново',
    address: 'ул. Любимова, д. 1',
    departments: ['Пульмонология', 'Хирургия', 'Неврология'],
  },
  {
    id: 'inst-3',
    name: 'Клинический центр «Медицина+»',
    shortName: 'Клиника «Медицина+»',
    city: 'Иваново',
    address: 'пр. Ленина, д. 42',
    departments: ['Терапия', 'Пульмонология', 'Реабилитация'],
  },
];

export interface UserProfile {
  id: string;
  role: UserRole;
  login: string;
  fullName: string;
  initials: string;
  institutionId: string;
  institutionName: string;
  department: string;
  postNumber?: number;
  wardNumber?: string;
  omsPolicy?: string;
}

export type CaseStatusVariant = 'success' | 'warning' | 'info';

export type HospitalCaseStatus = 'ACTIVE' | 'DISCHARGED';

export interface HospitalCaseSummary {
  id: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  institutionId: string;
  institutionName: string;
  department: string;
  wardNumber: string;
  postNumber: number;
  diagnosis: string;
  statusLabel: string;
  statusVariant: CaseStatusVariant;
  regimen: string;
  doctorId: string;
  doctorName: string;
  treatmentDay: number;
  treatmentStartDate: string; // YYYY-MM-DD
  treatmentEndDate: string; // YYYY-MM-DD
  caseStatus: HospitalCaseStatus;
  documentCount: number;
  nextHighlight?: string;
}

export interface Examination {
  id: string;
  caseId: string;
  doctorId: string;
  doctorName: string;
  complaints: string;
  objectiveStatus: string;
  summary: string;
  examinedAt: string;
}

export interface MedicalDocument {
  id: string;
  caseId: string;
  title: string;
  category: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  uploadedBy: string;
  createdAt: string;
}

export type PrescriptionType = 'MEDICATION' | 'PROCEDURE' | 'EXAM' | 'SURGERY';

export type PrescriptionStatus = 'PENDING' | 'DONE' | 'CANCELLED';

export interface Prescription {
  id: string;
  caseId: string;
  patientName?: string;
  wardNumber?: string;
  type: PrescriptionType;
  title: string;
  instructions: string;
  locationOrNote?: string;
  scheduledAt: string;
  status: PrescriptionStatus;
  createdBy: string;
  createdByName?: string;
  completedBy?: string;
  completedByName?: string;
  completedAt?: string;
}

export interface HospitalCaseDetail {
  summary: HospitalCaseSummary;
  examinations: Examination[];
  documents: MedicalDocument[];
  prescriptions: Prescription[];
}

export type SosStatus = 'ACTIVE' | 'ACCEPTED' | 'RESOLVED';

export interface SosAlert {
  id: string;
  caseId: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  wardNumber: string;
  postNumber: number;
  diagnosis: string;
  doctorName: string;
  status: SosStatus;
  createdAt: string;
  acceptedBy?: string;
  acceptedByName?: string;
  acceptedAt?: string;
}

export interface LoginRequest {
  role: UserRole;
  login: string;
  password: string;
}

export interface RegisterRequest {
  role: UserRole;
  login: string;
  password: string;
  fullName: string;
  institutionId: string;
  department: string;
  wardNumber?: string;
  postNumber?: number;
  patientAge?: number;
  omsPolicy?: string;
  diagnosis?: string;
}

export interface UpdateTreatmentTermRequest {
  treatmentStartDate: string; // YYYY-MM-DD
  treatmentEndDate: string; // YYYY-MM-DD
}

export interface ReadmitPatientRequest {
  institutionId: string;
  department: string;
  wardNumber?: string;
  diagnosis?: string;
}

export interface DemoLoginRequest {
  role: UserRole;
}

export interface LoginResponse {
  token: string;
  user: UserProfile;
  defaultCaseId?: string;
}

export interface CreateExaminationRequest {
  complaints: string;
  objectiveStatus: string;
  summary: string;
}

export interface UpdateExaminationRequest {
  complaints?: string;
  objectiveStatus?: string;
  summary?: string;
}

export interface CreatePrescriptionRequest {
  type: PrescriptionType;
  title: string;
  instructions: string;
  locationOrNote?: string;
  scheduledAt: string;
}

export interface CreatePrescriptionBatchRequest {
  type: PrescriptionType;
  title: string;
  instructions: string;
  locationOrNote?: string;
  startDate: string; // YYYY-MM-DD (local)
  endDate: string; // YYYY-MM-DD (local)
  times: string[]; // ['08:30', '20:30']
  tzOffsetMinutes?: number;
}

export interface UpdatePrescriptionStatusRequest {
  status: PrescriptionStatus;
}

export interface CreateSosRequest {
  caseId?: string;
}

export interface NotificationSettings {
  sosSoundBypassSilent: boolean;
  medicationReminders: boolean;
  procedureVibration: boolean;
}

export const SOCKET_EVENTS = {
  SOS_CREATED: 'sos:created',
  SOS_ACCEPTED: 'sos:accepted',
  CASE_UPDATED: 'case:updated',
  SCHEDULE_UPDATED: 'schedule:updated',
} as const;

export function parseStrictTimeHHMM(raw: string): { hours: number; minutes: number } | null {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return { hours, minutes };
}

export function formatLocalDateKey(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateKeyWithOffset(iso: string, tzOffsetMinutes: number): string {
  const ms = new Date(iso).getTime() - tzOffsetMinutes * 60 * 1000;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildLocalIsoTimestamp(
  dateKey: string,
  hours: number,
  minutes: number,
  tzOffsetMinutes?: number,
): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (tzOffsetMinutes !== undefined) {
    const utcMs = Date.UTC(y, m - 1, d, hours, minutes, 0, 0) + tzOffsetMinutes * 60 * 1000;
    return new Date(utcMs).toISOString();
  }
  const local = new Date(y, m - 1, d, hours, minutes, 0, 0);
  return local.toISOString();
}

export function enumerateDateKeys(startDate: string, endDate: string): string[] {
  const parseKey = (key: string): Date | null => {
    const m = key.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    if (
      dt.getUTCFullYear() !== Number(m[1]) ||
      dt.getUTCMonth() + 1 !== Number(m[2]) ||
      dt.getUTCDate() !== Number(m[3])
    ) {
      return null;
    }
    return dt;
  };

  const start = parseKey(startDate);
  const end = parseKey(endDate);
  if (!start || !end || start.getTime() > end.getTime()) return [];

  const result: string[] = [];
  const cursor = new Date(start.getTime());
  while (cursor.getTime() <= end.getTime()) {
    const y = cursor.getUTCFullYear();
    const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cursor.getUTCDate()).padStart(2, '0');
    result.push(`${y}-${m}-${d}`);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (result.length > 62) break;
  }
  return result;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate(),
  ).padStart(2, '0')}`;
}

export function formatRuDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`;
}

export function isTreatmentExpired(treatmentEndDate: string, todayKey?: string): boolean {
  const today = todayKey || formatLocalDateKey(new Date());
  return today > treatmentEndDate;
}

export function calcTreatmentDaysLeft(treatmentEndDate: string, todayKey?: string): number {
  const today = todayKey || formatLocalDateKey(new Date());
  const parseUtc = (k: string) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((parseUtc(treatmentEndDate) - parseUtc(today)) / (24 * 60 * 60 * 1000));
}

export interface PasswordRuleCheck {
  key: string;
  label: string;
  passed: boolean;
}

export function getPasswordRuleChecks(password: string, login?: string): PasswordRuleCheck[] {
  const normalizedLogin = login?.trim().toLowerCase();
  return [
    {
      key: 'length',
      label: 'Не менее 8 символов',
      passed: password.length >= 8,
    },
    {
      key: 'upper',
      label: 'Хотя бы 1 заглавная буква (A–Z / А–Я)',
      passed: /[A-ZА-ЯЁ]/.test(password),
    },
    {
      key: 'lower',
      label: 'Хотя бы 1 строчная буква (a–z / а–я)',
      passed: /[a-zа-яё]/.test(password),
    },
    {
      key: 'digit',
      label: 'Хотя бы 1 цифра (0–9)',
      passed: /\d/.test(password),
    },
    {
      key: 'special',
      label: 'Хотя бы 1 спецсимвол (!@#$%^&* и т.п.)',
      passed: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password),
    },
    {
      key: 'spaces_and_login',
      label: 'Без пробелов и не совпадает с логином',
      passed:
        password.length > 0 &&
        !/\s/.test(password) &&
        (!normalizedLogin || password.toLowerCase() !== normalizedLogin),
    },
  ];
}

export function validatePassword(password: string, login?: string): string | null {
  const checks = getPasswordRuleChecks(password, login);
  const failed = checks.find((c) => !c.passed);
  if (!failed) return null;
  return `Пароль не соответствует требованию: ${failed.label}`;
}
