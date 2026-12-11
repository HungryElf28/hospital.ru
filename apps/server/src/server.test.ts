import assert from 'assert';
import http from 'http';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { createHospitalServer } from './app';

function requestJson(
  baseUrl: string,
  method: string,
  route: string,
  body?: unknown,
  token?: string,
): Promise<{ status: number; data: Record<string, any> }> {
  return new Promise((resolve, reject) => {
    const url = new URL(route, baseUrl);
    const payload = body ? JSON.stringify(body) : undefined;
    const req = http.request(
      url,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode || 500, data: raw ? JSON.parse(raw) : {} });
          } catch {
            resolve({ status: res.statusCode || 500, data: { raw } });
          }
        });
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'hospital-test-uploads-'));
  const { httpServer, io } = await createHospitalServer({
    dbFilePath: null, // Запуск БД в оперативной памяти
    uploadsDir: tmpUploads,
  });

  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const addr = httpServer.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Доступность сервера
    const health = await requestJson(baseUrl, 'GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.ok, true);

    // 2. Проверка входа под тремя ролями
    const patientLogin = await requestJson(baseUrl, 'POST', '/api/auth/demo-login', { role: 'PATIENT' });
    assert.strictEqual(patientLogin.status, 200);
    const patientToken = patientLogin.data.token as string;
    const patientCaseId = patientLogin.data.defaultCaseId as string;
    assert.ok(patientCaseId);

    const doctorLogin = await requestJson(baseUrl, 'POST', '/api/auth/demo-login', { role: 'DOCTOR' });
    assert.strictEqual(doctorLogin.status, 200);
    const doctorToken = doctorLogin.data.token as string;

    const nurseLogin = await requestJson(baseUrl, 'POST', '/api/auth/demo-login', { role: 'NURSE' });
    assert.strictEqual(nurseLogin.status, 200);
    const nurseToken = nurseLogin.data.token as string;

    // 3. Попытка доступа к чужой медкарте
    const forbiddenCase = await requestJson(baseUrl, 'GET', '/api/cases/case-2', undefined, patientToken);
    assert.strictEqual(forbiddenCase.status, 403);

    // 4. Попытка изменения карты медсестрой
    const nurseExamAttempt = await requestJson(
      baseUrl,
      'POST',
      `/api/cases/${patientCaseId}/examinations`,
      { complaints: 'Тест', objectiveStatus: 'Тест', summary: 'Тест' },
      nurseToken,
    );
    assert.strictEqual(nurseExamAttempt.status, 403);

    // 5. Добаввление осмотра врачом, просмотр пациентом
    const doctorExam = await requestJson(
      baseUrl,
      'POST',
      `/api/cases/${patientCaseId}/examinations`,
      { complaints: 'Слабость', objectiveStatus: 'SpO2 99%', summary: 'Стабильно' },
      doctorToken,
    );
    assert.strictEqual(doctorExam.status, 201);

    const patientCaseDetail = await requestJson(
      baseUrl,
      'GET',
      `/api/cases/${patientCaseId}`,
      undefined,
      patientToken,
    );
    assert.strictEqual(patientCaseDetail.status, 200);
    assert.ok(patientCaseDetail.data.examinations.some((e: any) => e.summary === 'Стабильно'));

    // 6. Создание и выполнение назначений медсестрой
    const nurseRx = await requestJson(
      baseUrl,
      'POST',
      `/api/cases/${patientCaseId}/prescriptions`,
      {
        type: 'MEDICATION',
        title: 'Витамин C 500 мг',
        instructions: '1 таб. после обеда',
        scheduledAt: new Date().toISOString(),
      },
      nurseToken,
    );
    assert.strictEqual(nurseRx.status, 201);
    const rxId = nurseRx.data.prescription.id as string;

    const markDone = await requestJson(
      baseUrl,
      'PATCH',
      `/api/prescriptions/${rxId}/status`,
      { status: 'DONE' },
      nurseToken,
    );
    assert.strictEqual(markDone.status, 200);
    assert.strictEqual(markDone.data.status, 'DONE');

    // 7. Отправка сигнала тревожной кнопки и реагирование ммедсестры
    const sosCreate = await requestJson(baseUrl, 'POST', '/api/sos', {}, patientToken);
    assert.strictEqual(sosCreate.status, 201);
    const sosId = sosCreate.data.alert.id as string;
    assert.strictEqual(sosCreate.data.alert.status, 'ACTIVE');

    const sosDup = await requestJson(baseUrl, 'POST', '/api/sos', {}, patientToken);
    assert.strictEqual(sosDup.status, 200);
    assert.strictEqual(sosDup.data.alert.id, sosId);

    const sosAccept = await requestJson(baseUrl, 'PATCH', `/api/sos/${sosId}/accept`, {}, nurseToken);
    assert.strictEqual(sosAccept.status, 200);
    assert.strictEqual(sosAccept.data.alert.status, 'ACCEPTED');

    // 8. Проверка Корректного и некорректного назначения
    const invalidTimeBatch = await requestJson(
      baseUrl,
      'POST',
      `/api/cases/${patientCaseId}/prescriptions/batch`,
      {
        type: 'MEDICATION',
        title: 'Курсовой препарат',
        instructions: '1 таб.',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
        times: ['25:00'],
        tzOffsetMinutes: -180,
      },
      nurseToken,
    );
    assert.strictEqual(invalidTimeBatch.status, 400);

    const validBatch = await requestJson(
      baseUrl,
      'POST',
      `/api/cases/${patientCaseId}/prescriptions/batch`,
      {
        type: 'MEDICATION',
        title: 'Курсовой препарат',
        instructions: '1 таб. после еды',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
        times: ['20:30', '01:00'],
        tzOffsetMinutes: -180,
      },
      nurseToken,
    );
    assert.strictEqual(validBatch.status, 201);
    assert.strictEqual(validBatch.data.prescriptions.length, 6);

    const scheduleDay = await requestJson(
      baseUrl,
      'GET',
      '/api/schedule?date=2026-12-10&tzOffset=-180',
      undefined,
      nurseToken,
    );
    assert.strictEqual(scheduleDay.status, 200);
    assert.strictEqual(scheduleDay.data.items.length, 2);
    assert.ok(
      new Date(scheduleDay.data.items[0].scheduledAt).getTime() <
        new Date(scheduleDay.data.items[1].scheduledAt).getTime(),
    );

    // 9. Institutions, Registration (Patient & Doctor), Treatment term update, and Re-admission
    const instRes = await requestJson(baseUrl, 'GET', '/api/institutions');
    assert.strictEqual(instRes.status, 200);
    assert.ok(instRes.data.institutions.length >= 3);

    const weakReg = await requestJson(baseUrl, 'POST', '/api/auth/register', {
      role: 'DOCTOR',
      login: 'new_doc_weak',
      password: 'secret',
      fullName: 'Тестов Тест',
      institutionId: 'inst-2',
      department: 'Терапия',
    });
    assert.strictEqual(weakReg.status, 400);

    const regDoctor = await requestJson(baseUrl, 'POST', '/api/auth/register', {
      role: 'DOCTOR',
      login: 'new_doc_2',
      password: 'Hospital#2026',
      fullName: 'Соколова Мария Олеговна',
      institutionId: 'inst-2',
      department: 'Терапия',
    });
    assert.strictEqual(regDoctor.status, 201);
    assert.strictEqual(regDoctor.data.user.institutionId, 'inst-2');
    const newDocToken = regDoctor.data.token as string;

    const regPatient = await requestJson(baseUrl, 'POST', '/api/auth/register', {
      role: 'PATIENT',
      login: '99001-26',
      password: 'Patient!2026',
      fullName: 'Волков Артём Сергеевич',
      institutionId: 'inst-2',
      department: 'Терапия',
      wardNumber: '305',
    });
    assert.strictEqual(regPatient.status, 201);
    const newPatientToken = regPatient.data.token as string;
    const newPatientCaseId = regPatient.data.defaultCaseId as string;
    assert.ok(newPatientCaseId);

    // Блок переназначения, пока проходит лечение
    const blockedReadmit = await requestJson(
      baseUrl,
      'POST',
      '/api/cases/readmit',
      { institutionId: 'inst-3', department: 'Терапия' },
      newPatientToken,
    );
    assert.strictEqual(blockedReadmit.status, 400);

    // Запрет редактирования времени лечения медсестрой
    const nurseTermAttempt = await requestJson(
      baseUrl,
      'PATCH',
      `/api/cases/${newPatientCaseId}/treatment-term`,
      { treatmentStartDate: '2026-12-01', treatmentEndDate: '2026-12-02' },
      nurseToken,
    );
    assert.strictEqual(nurseTermAttempt.status, 403);

    // Установка срока лечения врачом
    const docTermUpdate = await requestJson(
      baseUrl,
      'PATCH',
      `/api/cases/${newPatientCaseId}/treatment-term`,
      { treatmentStartDate: '2020-01-01', treatmentEndDate: '2020-01-02' },
      newDocToken,
    );
    assert.strictEqual(docTermUpdate.status, 200);
    assert.strictEqual(docTermUpdate.data.summary.treatmentEndDate, '2020-01-02');

    // Успешное поступление пациента
    const okReadmit = await requestJson(
      baseUrl,
      'POST',
      '/api/cases/readmit',
      { institutionId: 'inst-3', department: 'Реабилитация', wardNumber: '12' },
      newPatientToken,
    );
    assert.strictEqual(okReadmit.status, 201);
    assert.strictEqual(okReadmit.data.user.institutionId, 'inst-3');
    assert.strictEqual(okReadmit.data.summary.institutionId, 'inst-3');

    console.log('ALL SERVER INTEGRATION TESTS PASSED (9/9)');
  } finally {
    io.close();
    httpServer.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('SERVER TESTS FAILED:', err);
  process.exit(1);
});
