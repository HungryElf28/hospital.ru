import assert from 'assert';
import { formatLocalDateKey, shiftDateKey } from '@hospital/shared';
import { LocalHospitalClient } from './localClient';

interface TestResult {
  name: string;
  passed: boolean;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (error) {
    results.push({ name, passed: false });
    console.error(`FAIL: ${name}`);
    console.error(error);
  }
}

async function main() {
  await runTest('demoLogin, getInstitutions and serverUrl accessors work as expected', async () => {
    const client = new LocalHospitalClient();
    client.setServerUrl('http://192.168.1.10:3001');
    assert.strictEqual(client.getServerUrl(), 'http://192.168.1.10:3001');

    const institutions = await client.getInstitutions();
    assert.ok(institutions.length >= 3);

    const patientSession = await client.demoLogin('PATIENT');
    assert.strictEqual(patientSession.user.role, 'PATIENT');
    assert.strictEqual(patientSession.defaultCaseId, 'case-1');

    const doctorSession = await client.demoLogin('DOCTOR');
    assert.strictEqual(doctorSession.user.role, 'DOCTOR');
    assert.strictEqual(doctorSession.defaultCaseId, undefined);
  });

  await runTest('register validates input and password, creates patient case and supports login', async () => {
    const client = new LocalHospitalClient();

    await assert.rejects(
      () =>
        client.register({
          role: 'PATIENT',
          login: '',
          password: 'Strong1!Password',
          fullName: 'Тест',
          institutionId: 'inst-1',
          department: 'Терапия',
        }),
      /Заполните ФИО, логин и пароль/,
    );

    await assert.rejects(
      () =>
        client.register({
          role: 'PATIENT',
          login: 'p-weak',
          password: '123',
          fullName: 'Тестов Тест',
          institutionId: 'inst-1',
          department: 'Терапия',
        }),
      /Пароль не соответствует требованию/,
    );

    const regPatient = await client.register({
      role: 'PATIENT',
      login: 'patient-new-1',
      password: 'Patient1!Strong',
      fullName: 'Орлов Денис Викторович',
      institutionId: 'inst-2',
      department: 'Хирургия',
      wardNumber: '410',
      patientAge: 41,
      diagnosis: 'Плановое наблюдение',
    });

    assert.strictEqual(regPatient.user.initials, 'ОД');
    assert.strictEqual(regPatient.user.institutionId, 'inst-2');
    assert.ok(regPatient.defaultCaseId);

    // Wrong password fails
    await assert.rejects(
      () =>
        client.login({
          role: 'PATIENT',
          login: 'patient-new-1',
          password: 'WrongPassword1!',
        }),
      /Неверный пароль/,
    );

    // Valid password succeeds and preserves defaultCaseId
    const loggedIn = await client.login({
      role: 'PATIENT',
      login: 'patient-new-1',
      password: 'Patient1!Strong',
    });
    assert.strictEqual(loggedIn.user.id, regPatient.user.id);
    assert.strictEqual(loggedIn.defaultCaseId, regPatient.defaultCaseId);
  });

  await runTest('getCases filters by role, institution, ward and search query', async () => {
    const client = new LocalHospitalClient();

    // Patient only sees own case
    await client.demoLogin('PATIENT');
    const patientCases = await client.getCases();
    assert.strictEqual(patientCases.length, 1);
    assert.strictEqual(patientCases[0].id, 'case-1');

    // Doctor in inst-1 sees seeded inst-1 cases and supports ward & search filters
    await client.demoLogin('DOCTOR');
    const allInst1 = await client.getCases();
    assert.strictEqual(allInst1.length, 3);

    const ward204 = await client.getCases({ ward: '204' });
    assert.strictEqual(ward204.length, 2);
    assert.ok(ward204.every((c) => c.wardNumber === '204'));

    const searchAsthma = await client.getCases({ q: 'астма' });
    assert.strictEqual(searchAsthma.length, 1);
    assert.strictEqual(searchAsthma[0].id, 'case-3');

    // Newly registered patient in inst-1 is visible to both doctor and nurse
    const regInst1Patient = await client.register({
      role: 'PATIENT',
      login: 'patient-inst1-nurse-check',
      password: 'Patient1!Check',
      fullName: 'Новиков Сергей Павлович',
      institutionId: 'inst-1',
      department: 'Пульмонология',
      wardNumber: '205',
    });
    await client.demoLogin('NURSE');
    const nurseCases = await client.getCases();
    assert.ok(nurseCases.some((c) => c.id === regInst1Patient.defaultCaseId));

    // Doctor registered in inst-2 does not see inst-1 cases
    await client.register({
      role: 'DOCTOR',
      login: 'doc-inst2',
      password: 'Doctor2!Strong',
      fullName: 'Воронова Ольга Игоревна',
      institutionId: 'inst-2',
      department: 'Хирургия',
    });
    const inst2Cases = await client.getCases();
    assert.strictEqual(inst2Cases.length, 0);
  });

  await runTest('examinations, documents and realtime callbacks work correctly', async () => {
    const client = new LocalHospitalClient();
    await client.demoLogin('DOCTOR');

    const updatedCaseIds: string[] = [];
    const disconnect = client.connectRealtime({
      onCaseUpdated: (caseId) => updatedCaseIds.push(caseId),
    });

    const exam = await client.createExamination('case-1', {
      complaints: 'Небольшой кашель',
      objectiveStatus: 'Т 36.7, SpO2 98%',
      summary: 'Продолжить терапию',
    });
    assert.strictEqual(exam.caseId, 'case-1');

    const edited = await client.updateExamination(exam.id, {
      summary: 'Выписка по плану',
    });
    assert.strictEqual(edited.summary, 'Выписка по плану');

    await assert.rejects(
      () => client.updateExamination('non-existent', { summary: 'test' }),
      /Осмотр не найден/,
    );

    await client.uploadDocument('case-1', {
      uri: 'file:///tmp/spirometry.pdf',
      name: 'Spirometry.pdf',
      title: 'Спирография повторная',
    });

    const detail = await client.getCaseDetail('case-1');
    assert.strictEqual(detail.summary.documentCount, 4);
    assert.ok(detail.examinations.some((e) => e.id === exam.id && e.summary === 'Выписка по плану'));
    assert.ok(detail.documents.some((d) => d.title === 'Спирография повторная'));
    assert.deepStrictEqual(updatedCaseIds, ['case-1', 'case-1', 'case-1']);

    disconnect();
  });

  await runTest('prescriptions batch validates times/dates, sorts schedule and updates status', async () => {
    const client = new LocalHospitalClient();
    await client.demoLogin('NURSE');

    const scheduleUpdatedCases: string[] = [];
    client.connectRealtime({
      onScheduleUpdated: (caseId) => scheduleUpdatedCases.push(caseId),
    });

    await assert.rejects(
      () =>
        client.createPrescriptionsBatch('case-1', {
          type: 'MEDICATION',
          title: 'Препарат',
          instructions: '   ',
          startDate: '2026-06-01',
          endDate: '2026-06-02',
          times: ['08:00'],
        }),
      /Укажите дозировку/,
    );

    const procedureNoNotes = await client.createPrescriptionsBatch('case-1', {
      type: 'PROCEDURE',
      title: 'Дыхательная гимнастика',
      instructions: '',
      startDate: '2026-06-03',
      endDate: '2026-06-03',
      times: ['10:00'],
    });
    assert.strictEqual(procedureNoNotes.length, 1);
    assert.strictEqual(procedureNoNotes[0].instructions, '');

    await assert.rejects(
      () =>
        client.createPrescriptionsBatch('case-1', {
          type: 'MEDICATION',
          title: 'Препарат',
          instructions: '1 таб.',
          startDate: '2026-06-01',
          endDate: '2026-06-02',
          times: ['25:00'],
        }),
      /Некорректное время/,
    );

    await assert.rejects(
      () =>
        client.createPrescriptionsBatch('case-1', {
          type: 'MEDICATION',
          title: 'Препарат',
          instructions: '1 таб.',
          startDate: '2026-06-05',
          endDate: '2026-06-01',
          times: ['08:00'],
        }),
      /Дата окончания должна быть не раньше даты начала/,
    );

    const created = await client.createPrescriptionsBatch('case-1', {
      type: 'PROCEDURE',
      title: 'Ингаляция курсом',
      instructions: '10 мин',
      startDate: '2026-06-01',
      endDate: '2026-06-02',
      times: ['20:30', '08:00'],
    });
    assert.strictEqual(created.length, 4);

    const daySchedule = await client.getSchedule({ date: '2026-06-01', ward: '204' });
    assert.strictEqual(daySchedule.length, 2);
    assert.ok(
      new Date(daySchedule[0].scheduledAt).getTime() <
        new Date(daySchedule[1].scheduledAt).getTime(),
    );

    await client.updatePrescriptionStatus(daySchedule[0].id, 'DONE');
    const refreshedDay = await client.getSchedule({ date: '2026-06-01', ward: '204' });
    assert.strictEqual(refreshedDay[0].status, 'DONE');
    assert.ok(refreshedDay[0].completedAt);

    await client.updatePrescriptionStatus(daySchedule[0].id, 'CANCELLED');
    const cancelledDay = await client.getSchedule({ date: '2026-06-01', ward: '204' });
    assert.strictEqual(cancelledDay[0].status, 'CANCELLED');
    assert.strictEqual(cancelledDay[0].completedAt, undefined);
    assert.strictEqual(scheduleUpdatedCases.length, 4);
  });

  await runTest('treatment term validation and patient readmission flow work end-to-end', async () => {
    const client = new LocalHospitalClient();
    const reg = await client.register({
      role: 'PATIENT',
      login: 'term-patient',
      password: 'Term1!Password',
      fullName: 'Кузнецов Илья Андреевич',
      institutionId: 'inst-1',
      department: 'Пульмонология',
      wardNumber: '202',
    });
    const caseId = reg.defaultCaseId!;

    // Cannot readmit while term is still active
    await assert.rejects(
      () =>
        client.readmitPatient({
          institutionId: 'inst-3',
          department: 'Реабилитация',
        }),
      /Срок лечения ещё не истёк/,
    );

    // Invalid date range throws
    await assert.rejects(
      () =>
        client.updateTreatmentTerm(caseId, {
          treatmentStartDate: '2026-06-10',
          treatmentEndDate: '2026-06-01',
        }),
      /Дата окончания не может быть раньше даты начала/,
    );

    // Move treatment term into the past, then readmit to inst-3
    const pastStart = shiftDateKey(formatLocalDateKey(new Date()), -10);
    const pastEnd = shiftDateKey(formatLocalDateKey(new Date()), -1);
    const updatedTerm = await client.updateTreatmentTerm(caseId, {
      treatmentStartDate: pastStart,
      treatmentEndDate: pastEnd,
    });
    assert.strictEqual(updatedTerm.treatmentEndDate, pastEnd);

    const readmit = await client.readmitPatient({
      institutionId: 'inst-3',
      department: 'Реабилитация',
      wardNumber: '15',
      diagnosis: 'Восстановительное лечение',
    });
    assert.notStrictEqual(readmit.defaultCaseId, caseId);
    assert.strictEqual(readmit.user.institutionId, 'inst-3');
    assert.strictEqual(readmit.user.wardNumber, '15');
    assert.strictEqual(readmit.summary.institutionId, 'inst-3');
    assert.strictEqual(readmit.summary.caseStatus, 'ACTIVE');

    const oldDetail = await client.getCaseDetail(caseId);
    assert.strictEqual(oldDetail.summary.caseStatus, 'DISCHARGED');
  });

  await runTest('SOS deduplicates active alert and notifies realtime handlers on create/accept', async () => {
    const client = new LocalHospitalClient();
    const events: string[] = [];
    client.connectRealtime({
      onSosCreated: (a) => events.push(`created:${a.id}`),
      onSosAccepted: (a) => events.push(`accepted:${a.id}`),
    });

    await client.demoLogin('PATIENT');
    const first = await client.triggerSos('case-1');
    const dup = await client.triggerSos('case-1');
    assert.strictEqual(dup.id, first.id);
    assert.strictEqual(first.status, 'ACTIVE');

    await client.demoLogin('NURSE');
    const accepted = await client.acceptSos(first.id);
    assert.strictEqual(accepted.status, 'ACCEPTED');
    assert.strictEqual(accepted.acceptedBy, 'u-nurse-1');

    await assert.rejects(() => client.acceptSos('sos-missing'), /Вызов SOS не найден/);
    assert.deepStrictEqual(events, [`created:${first.id}`, `accepted:${first.id}`]);
  });

  const failedCount = results.filter((r) => !r.passed).length;
  console.log(`\nLocalClient unit tests: ${results.length - failedCount}/${results.length} passed`);
  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
