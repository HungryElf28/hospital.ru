import assert from 'assert';
import jwt from 'jsonwebtoken';
import { Response } from 'express';
import { UserProfile } from '@hospital/shared';
import {
  AuthenticatedRequest,
  JWT_SECRET,
  createAuthMiddleware,
  requireRole,
  signAuthToken,
} from './auth';

interface TestResult {
  name: string;
  passed: boolean;
}

const results: TestResult[] = [];

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (error) {
    results.push({ name, passed: false });
    console.error(`FAIL: ${name}`);
    console.error(error);
  }
}

const SAMPLE_DOCTOR: UserProfile = {
  id: 'u-doctor-1',
  role: 'DOCTOR',
  login: 'smirnov',
  fullName: 'Д-р Смирнов А.В.',
  initials: 'СА',
  institutionId: 'inst-1',
  institutionName: 'Стационар №1',
  department: 'Пульмонология',
};

function createMockRes() {
  const state: { statusCode: number; body: unknown } = {
    statusCode: 200,
    body: undefined,
  };
  const res = {
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      return this;
    },
  } as unknown as Response;

  return { res, state };
}

runTest('signAuthToken encodes user id and role into verifiable JWT', () => {
  const token = signAuthToken(SAMPLE_DOCTOR);
  const decoded = jwt.verify(token, JWT_SECRET) as { sub: string; role: string };
  assert.strictEqual(decoded.sub, SAMPLE_DOCTOR.id);
  assert.strictEqual(decoded.role, 'DOCTOR');
});

runTest('createAuthMiddleware returns 401 when token is missing or malformed header', () => {
  const middleware = createAuthMiddleware(() => SAMPLE_DOCTOR);

  const reqMissing = { headers: {}, query: {} } as unknown as AuthenticatedRequest;
  const { res: res1, state: state1 } = createMockRes();
  let nextCalled1 = false;
  middleware(reqMissing, res1, () => {
    nextCalled1 = true;
  });
  assert.strictEqual(nextCalled1, false);
  assert.strictEqual(state1.statusCode, 401);
  assert.deepStrictEqual(state1.body, { error: 'Требуется авторизация' });

  const reqBasic = {
    headers: { authorization: 'Basic abc123' },
    query: {},
  } as unknown as AuthenticatedRequest;
  const { res: res2, state: state2 } = createMockRes();
  let nextCalled2 = false;
  middleware(reqBasic, res2, () => {
    nextCalled2 = true;
  });
  assert.strictEqual(nextCalled2, false);
  assert.strictEqual(state2.statusCode, 401);
});

runTest('createAuthMiddleware returns 401 on invalid JWT or missing user', () => {
  const middlewareExisting = createAuthMiddleware((id) =>
    id === SAMPLE_DOCTOR.id ? SAMPLE_DOCTOR : undefined,
  );

  const reqBadJwt = {
    headers: { authorization: 'Bearer invalid.jwt.token' },
    query: {},
  } as unknown as AuthenticatedRequest;
  const { res: res1, state: state1 } = createMockRes();
  let next1 = false;
  middlewareExisting(reqBadJwt, res1, () => {
    next1 = true;
  });
  assert.strictEqual(next1, false);
  assert.strictEqual(state1.statusCode, 401);
  assert.deepStrictEqual(state1.body, { error: 'Недействительный токен' });

  const unknownUserToken = signAuthToken({ ...SAMPLE_DOCTOR, id: 'u-deleted' });
  const reqMissingUser = {
    headers: { authorization: `Bearer ${unknownUserToken}` },
    query: {},
  } as unknown as AuthenticatedRequest;
  const { res: res2, state: state2 } = createMockRes();
  let next2 = false;
  middlewareExisting(reqMissingUser, res2, () => {
    next2 = true;
  });
  assert.strictEqual(next2, false);
  assert.strictEqual(state2.statusCode, 401);
  assert.deepStrictEqual(state2.body, { error: 'Пользователь не найден' });
});

runTest('createAuthMiddleware accepts Bearer header and query ?token= and populates req.user', () => {
  const middleware = createAuthMiddleware((id) =>
    id === SAMPLE_DOCTOR.id ? SAMPLE_DOCTOR : undefined,
  );
  const validToken = signAuthToken(SAMPLE_DOCTOR);

  const reqBearer = {
    headers: { authorization: `Bearer ${validToken}` },
    query: {},
  } as unknown as AuthenticatedRequest;
  const { res: res1 } = createMockRes();
  let next1 = false;
  middleware(reqBearer, res1, () => {
    next1 = true;
  });
  assert.strictEqual(next1, true);
  assert.deepStrictEqual(reqBearer.user, SAMPLE_DOCTOR);

  const reqQuery = {
    headers: {},
    query: { token: validToken },
  } as unknown as AuthenticatedRequest;
  const { res: res2 } = createMockRes();
  let next2 = false;
  middleware(reqQuery, res2, () => {
    next2 = true;
  });
  assert.strictEqual(next2, true);
  assert.deepStrictEqual(reqQuery.user, SAMPLE_DOCTOR);
});

runTest('requireRole enforces allowed roles and denies unauthorized users', () => {
  const doctorOnly = requireRole('DOCTOR');

  const reqNoUser = {} as AuthenticatedRequest;
  const { res: res1, state: state1 } = createMockRes();
  let next1 = false;
  doctorOnly(reqNoUser, res1, () => {
    next1 = true;
  });
  assert.strictEqual(next1, false);
  assert.strictEqual(state1.statusCode, 403);

  const reqNurse = { user: { ...SAMPLE_DOCTOR, role: 'NURSE' } } as AuthenticatedRequest;
  const { res: res2, state: state2 } = createMockRes();
  let next2 = false;
  doctorOnly(reqNurse, res2, () => {
    next2 = true;
  });
  assert.strictEqual(next2, false);
  assert.strictEqual(state2.statusCode, 403);

  const reqDoctor = { user: SAMPLE_DOCTOR } as AuthenticatedRequest;
  const { res: res3 } = createMockRes();
  let next3 = false;
  doctorOnly(reqDoctor, res3, () => {
    next3 = true;
  });
  assert.strictEqual(next3, true);
});

const failedCount = results.filter((r) => !r.passed).length;
console.log(`\nAuth unit tests: ${results.length - failedCount}/${results.length} passed`);
if (failedCount > 0) {
  process.exit(1);
}
