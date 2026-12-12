import assert from 'assert';
import {
  DEFAULT_INSTITUTIONS,
  buildLocalIsoTimestamp,
  calcTreatmentDaysLeft,
  enumerateDateKeys,
  formatDateKeyWithOffset,
  formatLocalDateKey,
  formatRuDate,
  getPasswordRuleChecks,
  isTreatmentExpired,
  parseStrictTimeHHMM,
  shiftDateKey,
  validatePassword,
} from './index';

interface TestResult {
  name: string;
  passed: boolean;
  error?: unknown;
}

const results: TestResult[] = [];

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (error) {
    results.push({ name, passed: false, error });
    console.error(`FAIL: ${name}`);
    console.error(error);
  }
}

runTest('parseStrictTimeHHMM accepts valid 24h times and trims spaces', () => {
  assert.deepStrictEqual(parseStrictTimeHHMM('00:00'), { hours: 0, minutes: 0 });
  assert.deepStrictEqual(parseStrictTimeHHMM('9:05'), { hours: 9, minutes: 5 });
  assert.deepStrictEqual(parseStrictTimeHHMM(' 23:59 '), { hours: 23, minutes: 59 });
});

runTest('parseStrictTimeHHMM rejects invalid hours, minutes and formats', () => {
  assert.strictEqual(parseStrictTimeHHMM('24:00'), null);
  assert.strictEqual(parseStrictTimeHHMM('25:00'), null);
  assert.strictEqual(parseStrictTimeHHMM('12:60'), null);
  assert.strictEqual(parseStrictTimeHHMM('12:5'), null);
  assert.strictEqual(parseStrictTimeHHMM('abc'), null);
  assert.strictEqual(parseStrictTimeHHMM(''), null);
});

runTest('formatLocalDateKey formats Date with zero-padded month and day', () => {
  const dt = new Date(2026, 0, 5, 14, 30, 0);
  assert.strictEqual(formatLocalDateKey(dt), '2026-01-05');
});

runTest('buildLocalIsoTimestamp and formatDateKeyWithOffset preserve local date across UTC offset', () => {
  // UTC+3 -> getTimezoneOffset() === -180; 01:15 local time is 22:15 UTC of previous day
  const iso = buildLocalIsoTimestamp('2026-05-10', 1, 15, -180);
  assert.strictEqual(iso, '2026-05-09T22:15:00.000Z');
  assert.strictEqual(formatDateKeyWithOffset(iso, -180), '2026-05-10');
});

runTest('enumerateDateKeys generates inclusive range including leap days', () => {
  assert.deepStrictEqual(enumerateDateKeys('2026-05-01', '2026-05-03'), [
    '2026-05-01',
    '2026-05-02',
    '2026-05-03',
  ]);
  assert.deepStrictEqual(enumerateDateKeys('2026-05-01', '2026-05-01'), ['2026-05-01']);
  assert.deepStrictEqual(enumerateDateKeys('2024-02-28', '2024-03-01'), [
    '2024-02-28',
    '2024-02-29',
    '2024-03-01',
  ]);
});

runTest('enumerateDateKeys returns empty array for invalid or reversed dates and caps long ranges', () => {
  assert.deepStrictEqual(enumerateDateKeys('2026-05-05', '2026-05-01'), []);
  assert.deepStrictEqual(enumerateDateKeys('2026-02-30', '2026-03-01'), []);
  assert.deepStrictEqual(enumerateDateKeys('bad-date', '2026-03-01'), []);
  const longRange = enumerateDateKeys('2026-01-01', '2026-12-31');
  assert.strictEqual(longRange.length, 63);
});

runTest('shiftDateKey shifts across month and year boundaries', () => {
  assert.strictEqual(shiftDateKey('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(shiftDateKey('2026-03-01', -1), '2026-02-28');
  assert.strictEqual(shiftDateKey('2026-05-10', 0), '2026-05-10');
});

runTest('formatRuDate converts YYYY-MM-DD to DD.MM.YYYY and keeps malformed string', () => {
  assert.strictEqual(formatRuDate('2026-05-09'), '09.05.2026');
  assert.strictEqual(formatRuDate('invalid'), 'invalid');
});

runTest('isTreatmentExpired and calcTreatmentDaysLeft handle active, boundary and expired dates', () => {
  assert.strictEqual(isTreatmentExpired('2026-05-10', '2026-05-09'), false);
  assert.strictEqual(isTreatmentExpired('2026-05-10', '2026-05-10'), false);
  assert.strictEqual(isTreatmentExpired('2026-05-10', '2026-05-11'), true);

  assert.strictEqual(calcTreatmentDaysLeft('2026-05-15', '2026-05-10'), 5);
  assert.strictEqual(calcTreatmentDaysLeft('2026-05-10', '2026-05-10'), 0);
  assert.strictEqual(calcTreatmentDaysLeft('2026-05-08', '2026-05-10'), -2);
});

runTest('validatePassword accepts strong Latin and Cyrillic passwords', () => {
  assert.strictEqual(validatePassword('Strong1!Pass', 'smirnov'), null);
  assert.strictEqual(validatePassword('Пароль12!Клин', 'ivanov'), null);
  const checks = getPasswordRuleChecks('Strong1!Pass', 'smirnov');
  assert.strictEqual(checks.length, 6);
  assert.ok(checks.every((rule) => rule.passed));
});

runTest('validatePassword reports specific failed rule', () => {
  assert.ok(validatePassword('Ab1!', 'user')?.includes('Не менее 8'));
  assert.ok(validatePassword('lowercase1!', 'user')?.includes('заглавная'));
  assert.ok(validatePassword('UPPERCASE1!', 'user')?.includes('строчная'));
  assert.ok(validatePassword('NoDigits!!', 'user')?.includes('цифра'));
  assert.ok(validatePassword('NoSpecial123', 'user')?.includes('спецсимвол'));
  assert.ok(validatePassword('Has Space1!', 'user')?.includes('Без пробелов'));
  assert.ok(validatePassword('Smirnov1!', ' smirnov1! ')?.includes('не совпадает с логином'));
});

runTest('DEFAULT_INSTITUTIONS contains valid institutions with departments', () => {
  assert.ok(DEFAULT_INSTITUTIONS.length >= 1);
  for (const inst of DEFAULT_INSTITUTIONS) {
    assert.ok(inst.id.trim().length > 0);
    assert.ok(inst.name.trim().length > 0);
    assert.ok(inst.shortName.trim().length > 0);
    assert.ok(inst.departments.length > 0);
  }
});

const failedCount = results.filter((r) => !r.passed).length;
console.log(`\nShared unit tests: ${results.length - failedCount}/${results.length} passed`);
if (failedCount > 0) {
  process.exit(1);
}
