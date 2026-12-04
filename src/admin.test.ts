import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleAdmin } from './admin.ts';
import { createTestD1 } from './test-d1.ts';

const env = (ok = true) => ({
  DB: createTestD1(),
  ADMIN_LIMIT: { limit: async () => ({ success: ok }) } as unknown as RateLimit,
  ADMIN_PASSWORD: 'correct-horse-battery',
  CLINIC_NAME: 'テスト内科',
});
const get = (auth?: string) => new Request('https://chat.test/admin', { headers: auth ? { authorization: auth } : {} });
const basic = (s: string) => 'Basic ' + Buffer.from(s, 'utf8').toString('base64');

test('パスワードが合うときだけ開く。壊れた値でも落ちない', async () => {
  assert.equal((await handleAdmin(get(basic('admin:correct-horse-battery')), env())).status, 200);
  assert.equal((await handleAdmin(get(basic('admin:wrong')), env())).status, 401);
  assert.equal((await handleAdmin(get('Basic %%%'), env())).status, 401);
  assert.equal((await handleAdmin(get(), env())).status, 401);
});

test('短いパスワードの設定では誰も入れない', async () => {
  const e = { ...env(), ADMIN_PASSWORD: 'short' };
  assert.equal((await handleAdmin(get(basic('admin:short')), e)).status, 401);
});

test('よそのページからの POST は断る・試しすぎは断る', async () => {
  const post = new Request('https://chat.test/admin/dismiss', {
    method: 'POST',
    headers: { authorization: basic('admin:correct-horse-battery'), origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' },
    body: 'id=1',
  });
  assert.equal((await handleAdmin(post, env())).status, 403);
  assert.equal((await handleAdmin(get(basic('admin:correct-horse-battery')), env(false))).status, 429);
});
