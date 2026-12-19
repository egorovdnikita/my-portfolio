import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { scrub } from '../src/logic.ts';

test('Контакты скрываются целиком, повторная обработка не меняет текст', () => {
  for (const contact of [
    '+7.900.000.00.00', '+7 (900) 000‑00‑00', '202.555.0100', '8 900 000-00-00',
    'user+hello@example.com', 'тест@пример.рф', 'имя@[скрыто]', '@example_user',
    'пример.рф/работы', 'https://пример.рф/работы', 'example.com?contact=1',
  ]) {
    const masked = scrub(`Для связи ${contact} или в чате`);
    assert.equal(masked, 'Для связи [скрыто] или в чате', contact);
    assert.equal(scrub(masked), masked);
  }
  const question = 'Зачем 4 ширины и 900 экранов? Что показал A/B-тест?';
  assert.equal(scrub(question), question);
});

test('Worker скрывает контакты до AI, в журнале и в сводке, включая вопросы за пределами порции очистки', async (t) => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../src/index.ts', import.meta.url))],
    bundle: true, format: 'esm', write: false, loader: { '.bin': 'binary' },
  });
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const reports: string[] = [];
  const modelInputs: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    reports.push(JSON.parse(options.body).text);
    return new Response();
  });
  const env = {
    ALLOWED_ORIGINS: 'https://example.com', TG_BOT_TOKEN: 'test', TG_CHAT_ID: 'test',
    AI: { run: async (_model, { text }) => {
      modelInputs.push(...text);
      return { data: [new Float32Array(1024)] };
    } },
    DB: {
      prepare: (sql: string) => ({ bind: (...params) => ({
        run: () => db.prepare(sql).run(...params),
        first: () => db.prepare(sql).get(...params),
        all: () => ({ results: db.prepare(sql).all(...params) }),
      }) }),
      batch: (statements) => statements.map((s) => s.run()),
    },
  };
  const jobs: Promise<unknown>[] = [];
  for (const text of ['Позвоните на +7.900.000.00.00', 'Обсудим оффер? тест@пример.рф']) {
    const response = await worker.fetch(new Request('https://example.com/ask', {
      method: 'POST', headers: { Origin: env.ALLOWED_ORIGINS },
      body: JSON.stringify({ caseId: '1win', text }),
    }), env, { waitUntil: (job) => jobs.push(job) });
    assert.equal(response.status, 200);
  }
  await Promise.all(jobs);
  assert.deepEqual(modelInputs, ['Позвоните на [скрыто]']);
  const questions = () => db.prepare('SELECT question FROM log ORDER BY id').all().map((row) => row.question);
  assert.deepEqual(questions(), ['Позвоните на [скрыто]', 'Обсудим оффер? [скрыто]']);

  const insert = db.prepare("INSERT INTO log (created_at, case_id, question, status) VALUES (?, '1win', ?, 'personal')");
  for (let i = 0; i < 41; i++) insert.run(new Date().toISOString(), `Архив ${i} пример.рф`);
  await worker.scheduled({}, env);
  assert.equal(questions().filter((q) => q.includes('пример.рф')).length, 1);
  assert.match(reports[0], /Архив 40 \[скрыто\]/);
  assert.doesNotMatch(reports[0], /пример|900|@/);
  await worker.scheduled({}, env);
  assert.equal(questions().length, 43);
  assert.ok(questions().every((question) => question.endsWith('[скрыто]')));
  const { n } = db.prepare('SELECT total_changes() AS n').get();
  await worker.scheduled({}, env);
  assert.equal(db.prepare('SELECT total_changes() AS n').get().n, n);
});
