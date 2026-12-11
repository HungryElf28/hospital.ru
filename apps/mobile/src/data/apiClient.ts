import { Platform } from 'react-native';
import { io, Socket } from 'socket.io-client';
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
  SOCKET_EVENTS,
  SosAlert,
  UpdateExaminationRequest,
  UpdateTreatmentTermRequest,
  UserProfile,
  UserRole,
} from '@hospital/shared';
import { HospitalRealtimeHandlers, IHospitalClient, UploadPdfInput } from './client';

function getDefaultServerUrl(): string {
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3001';
  }
  return 'http://localhost:3001';
}

export class ApiHospitalClient implements IHospitalClient {
  readonly mode = 'api' as const;
  private serverUrl: string = getDefaultServerUrl();
  private token: string | null = null;

  setServerUrl(url: string): void {
    this.serverUrl = url.replace(/\/+$/, '');
  }

  getServerUrl(): string {
    return this.serverUrl;
  }

  setToken(token: string | null): void {
    this.token = token;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = {
      ...(init?.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      ...(init?.headers as Record<string, string> | undefined),
    };

    const res = await fetch(`${this.serverUrl}/api${path}`, {
      ...init,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Ошибка сервера (${res.status})`);
    }
    return data as T;
  }

  async getInstitutions(): Promise<MedicalInstitution[]> {
    const res = await this.request<{ institutions: MedicalInstitution[] }>('/institutions');
    return res.institutions;
  }

  login(req: LoginRequest): Promise<LoginResponse> {
    return this.request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  register(req: RegisterRequest): Promise<LoginResponse> {
    return this.request<LoginResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  demoLogin(role: UserRole): Promise<LoginResponse> {
    return this.request<LoginResponse>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
  }

  async getCases(params?: { ward?: string; q?: string }): Promise<HospitalCaseSummary[]> {
    const query = new URLSearchParams();
    if (params?.ward) query.set('ward', params.ward);
    if (params?.q) query.set('q', params.q);
    const qs = query.toString();
    const res = await this.request<{ cases: HospitalCaseSummary[] }>(
      `/cases${qs ? `?${qs}` : ''}`,
    );
    return res.cases;
  }

  getCaseDetail(caseId: string): Promise<HospitalCaseDetail> {
    return this.request<HospitalCaseDetail>(`/cases/${caseId}`);
  }

  async updateTreatmentTerm(
    caseId: string,
    req: UpdateTreatmentTermRequest,
  ): Promise<HospitalCaseSummary> {
    const res = await this.request<{ summary: HospitalCaseSummary }>(
      `/cases/${caseId}/treatment-term`,
      { method: 'PATCH', body: JSON.stringify(req) },
    );
    return res.summary;
  }

  readmitPatient(req: ReadmitPatientRequest): Promise<{
    user: UserProfile;
    defaultCaseId: string;
    summary: HospitalCaseSummary;
  }> {
    return this.request('/cases/readmit', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  async createExamination(
    caseId: string,
    req: CreateExaminationRequest,
  ): Promise<Examination> {
    const res = await this.request<{ examination: Examination }>(
      `/cases/${caseId}/examinations`,
      { method: 'POST', body: JSON.stringify(req) },
    );
    return res.examination;
  }

  async updateExamination(
    examId: string,
    req: UpdateExaminationRequest,
  ): Promise<Examination> {
    const res = await this.request<{ examination: Examination }>(`/examinations/${examId}`, {
      method: 'PATCH',
      body: JSON.stringify(req),
    });
    return res.examination;
  }

  async uploadDocument(caseId: string, file: UploadPdfInput): Promise<MedicalDocument> {
    const formData = new FormData();
    if (file.title) formData.append('title', file.title);
    if (file.category) formData.append('category', file.category);
    formData.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType || 'application/pdf',
    } as unknown as Blob);

    const res = await this.request<{ document: MedicalDocument }>(`/cases/${caseId}/documents`, {
      method: 'POST',
      body: formData,
    });
    return res.document;
  }

  getDocumentViewUrl(docId: string): string {
    const tokenQuery = this.token ? `?token=${encodeURIComponent(this.token)}` : '';
    return `${this.serverUrl}/api/documents/${docId}/file${tokenQuery}`;
  }

  async getSchedule(params?: { date?: string; ward?: string }): Promise<Prescription[]> {
    const query = new URLSearchParams();
    if (params?.date) {
      query.set('date', params.date);
      query.set('tzOffset', String(new Date().getTimezoneOffset()));
    }
    if (params?.ward) query.set('ward', params.ward);
    const qs = query.toString();
    const res = await this.request<{ items: Prescription[] }>(
      `/schedule${qs ? `?${qs}` : ''}`,
    );
    return [...res.items].sort(
      (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
  }

  async createPrescription(
    caseId: string,
    req: CreatePrescriptionRequest,
  ): Promise<Prescription> {
    const res = await this.request<{ prescription: Prescription }>(
      `/cases/${caseId}/prescriptions`,
      { method: 'POST', body: JSON.stringify(req) },
    );
    return res.prescription;
  }

  async createPrescriptionsBatch(
    caseId: string,
    req: CreatePrescriptionBatchRequest,
  ): Promise<Prescription[]> {
    const res = await this.request<{ prescriptions: Prescription[] }>(
      `/cases/${caseId}/prescriptions/batch`,
      {
        method: 'POST',
        body: JSON.stringify({
          ...req,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
        }),
      },
    );
    return res.prescriptions;
  }

  async updatePrescriptionStatus(id: string, status: PrescriptionStatus): Promise<void> {
    await this.request(`/prescriptions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  async getSosAlerts(): Promise<SosAlert[]> {
    const res = await this.request<{ alerts: SosAlert[] }>('/sos');
    return res.alerts;
  }

  async triggerSos(caseId?: string): Promise<SosAlert> {
    const res = await this.request<{ alert: SosAlert }>('/sos', {
      method: 'POST',
      body: JSON.stringify({ caseId }),
    });
    return res.alert;
  }

  async acceptSos(sosId: string): Promise<SosAlert> {
    const res = await this.request<{ alert: SosAlert }>(`/sos/${sosId}/accept`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    return res.alert;
  }

  connectRealtime(handlers: HospitalRealtimeHandlers): () => void {
    const socket: Socket = io(this.serverUrl, {
      transports: ['websocket', 'polling'],
      auth: this.token ? { token: this.token } : undefined,
    });

    socket.on(SOCKET_EVENTS.SOS_CREATED, (alert: SosAlert) => {
      handlers.onSosCreated?.(alert);
    });
    socket.on(SOCKET_EVENTS.SOS_ACCEPTED, (alert: SosAlert) => {
      handlers.onSosAccepted?.(alert);
    });
    socket.on(SOCKET_EVENTS.CASE_UPDATED, (payload: { caseId: string }) => {
      handlers.onCaseUpdated?.(payload.caseId);
    });
    socket.on(SOCKET_EVENTS.SCHEDULE_UPDATED, (payload: { caseId: string }) => {
      handlers.onScheduleUpdated?.(payload.caseId);
    });

    return () => {
      socket.disconnect();
    };
  }
}
