import {
  CreateExaminationRequest,
  CreatePrescriptionBatchRequest,
  CreatePrescriptionRequest,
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
} from '@hospital/shared';

export type DataMode = 'api' | 'local';

export interface UploadPdfInput {
  uri: string;
  name: string;
  mimeType?: string;
  title?: string;
  category?: string;
  sizeBytes?: number;
}

export interface HospitalRealtimeHandlers {
  onSosCreated?: (alert: SosAlert) => void;
  onSosAccepted?: (alert: SosAlert) => void;
  onCaseUpdated?: (caseId: string) => void;
  onScheduleUpdated?: (caseId: string) => void;
}

export interface IHospitalClient {
  readonly mode: DataMode;
  setServerUrl(url: string): void;
  getServerUrl(): string;
  setToken(token: string | null): void;

  getInstitutions(): Promise<MedicalInstitution[]>;
  login(req: LoginRequest): Promise<LoginResponse>;
  register(req: RegisterRequest): Promise<LoginResponse>;
  demoLogin(role: UserRole): Promise<LoginResponse>;

  getCases(params?: { ward?: string; q?: string }): Promise<HospitalCaseSummary[]>;
  getCaseDetail(caseId: string): Promise<HospitalCaseDetail>;
  updateTreatmentTerm(
    caseId: string,
    req: UpdateTreatmentTermRequest,
  ): Promise<HospitalCaseSummary>;
  readmitPatient(req: ReadmitPatientRequest): Promise<{
    user: UserProfile;
    defaultCaseId: string;
    summary: HospitalCaseSummary;
  }>;

  createExamination(caseId: string, req: CreateExaminationRequest): Promise<Examination>;
  updateExamination(examId: string, req: UpdateExaminationRequest): Promise<Examination>;

  uploadDocument(caseId: string, file: UploadPdfInput): Promise<MedicalDocument>;
  getDocumentViewUrl(docId: string): string;

  getSchedule(params?: { date?: string; ward?: string }): Promise<Prescription[]>;
  createPrescription(caseId: string, req: CreatePrescriptionRequest): Promise<Prescription>;
  createPrescriptionsBatch(
    caseId: string,
    req: CreatePrescriptionBatchRequest,
  ): Promise<Prescription[]>;
  updatePrescriptionStatus(id: string, status: PrescriptionStatus): Promise<void>;

  getSosAlerts(): Promise<SosAlert[]>;
  triggerSos(caseId?: string): Promise<SosAlert>;
  acceptSos(sosId: string): Promise<SosAlert>;

  connectRealtime(handlers: HospitalRealtimeHandlers): () => void;
}
