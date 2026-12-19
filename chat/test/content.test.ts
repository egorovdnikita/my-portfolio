import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decide, directReply, FORBIDDEN_EXAMPLES, rank, type Kb } from '../src/logic.ts';
import { loadVectors, type VectorIndex } from '../src/vectors.ts';

const read = (name: string) => readFileSync(new URL(`../kb/${name}`, import.meta.url));
const load = (name: string): Kb => JSON.parse(read(`${name}.json`).toString());
const cashier = load('cashier');
const cases = [cashier, load('design-system')];
const common = load('common');
const index: VectorIndex = JSON.parse(read('vectors.index.json').toString());
const vectors = loadVectors(read('vectors.bin'), index);

test('у каждой формулировки один ответ в пределах кейса и общей базы', () => {
  for (const kb of cases) {
    const seen = new Map<string, string>();
    for (const entry of [...kb.entries, ...common.entries]) {
      for (const question of entry.questions) {
        const key = question.trim().toLowerCase().replaceAll('ё', 'е').replace(/[?!.]+$/, '');
        assert.ok(!seen.has(key), `${question} — ${seen.get(key)} / ${entry.id}`);
        seen.set(key, entry.id);
      }
    }
  }
});

test('сроки вывода и устройства ведут к профильным ответам без равных совпадений', () => {
  const all = { ...vectors.cases[cashier.caseId], ...vectors.common };
  for (const [question, id] of [['Сколько идёт вывод?', 'payout-time'], ['Под какие устройства делали?', 'devices']]) {
    const entry = cashier.entries.find((e) => e.id === id && !e.draft)!;
    const i = entry.questions.indexOf(question);
    assert.ok(i >= 0, question);
    const [first, second] = rank(all[id][i], all);
    assert.equal(first.id, id);
    assert.ok(first.score > second.score, question);
  }
});

test('индекс векторов совпадает с порядком записей и числом вопросов в каждой', () => {
  const counts = (kb: Kb) => kb.entries.map((e) => [e.id, e.questions.length]);
  assert.deepEqual(Object.keys(index.cases), cases.map((kb) => kb.caseId));
  for (const kb of cases) assert.deepEqual(Object.entries(index.cases[kb.caseId]), counts(kb));
  assert.deepEqual(Object.entries(index.common), counts(common));
  assert.equal(index.forbidden, FORBIDDEN_EXAMPLES.length);
});

test('помощь предлагает вопросы для обоих кейсов и не ссылается на отсутствующие кнопки', () => {
  const help = common.entries.find((e) => e.id === 'help' && !e.draft)!;
  for (const messages of [help.answer, ...(help.variants ?? [])]) {
    const text = messages.join(' ');
    assert.doesNotMatch(text, /нажмите|подсказк|кнопк/i);
    const examples = [...text.matchAll(/«([^»]+)»/g)].map((m) => m[1]);
    assert.ok(examples.length > 0);
    for (const kb of cases) for (const q of examples) {
      assert.ok(kb.entries.some((e) => !e.draft && e.questions.includes(q)), `${kb.caseId}: ${q}`);
    }
  }
});

test('публичные ответы и их варианты не повторяют черновики об уровне языка и ведении roadmap', () => {
  for (const kb of [...cases, common]) for (const entry of kb.entries) {
    if (entry.draft) continue;
    for (const messages of [entry.answer, ...(entry.variants ?? []), ...Object.values(entry.specific ?? {})]) {
      assert.doesNotMatch(messages.join(' '), /[BВ]1|roadmap системы вёл я|я вёл roadmap/i, entry.id);
    }
  }
});

test('Частные ответы доступны для своих вопросов напрямую и через векторный поиск', () => {
  for (const source of cases) {
    const kb = { ...source, entries: [...source.entries, ...common.entries] };
    const all = { ...vectors.cases[kb.caseId], ...vectors.common };
    for (const entry of kb.entries) {
      for (const [q, expected] of Object.entries(entry.specific ?? {})) {
        const index = entry.questions.indexOf(q);
        assert.ok(!entry.draft && index >= 0, q);
        assert.ok(expected.length > 0 && expected.length <= 3, q);
        for (const line of expected) {
          assert.ok(line.trim() && line.length <= 52, line);
          assert.doesNotMatch(line, /1win|jetton|tonplay|https?:|@/i);
          if (entry.telegram) assert.doesNotMatch(line, /Telegram/i);
        }
        const direct = directReply(kb, 'Привет! Подскажи, ' + q.toLowerCase(), [entry.id]);
        assert.equal(direct?.entryId, entry.id, q);
        assert.deepEqual(direct.messages, expected, q);
        const ranked = rank(all[entry.id][index], all);
        assert.equal(ranked[0].questionIndex, index, q);
        assert.deepEqual(decide(kb, ranked, []).messages, expected, q);
      }
    }
  }
});

test('Вопрос об исполнителе не подменяется рассказом о тесте, а общий ответ остаётся доступен', () => {
  const lead = directReply(cashier, 'Кто вёл тест?', [])!;
  assert.match(lead.messages[0], /дизайнер из моей команды/i);
  const experiment = directReply(cashier, 'Что тестировали?', [lead.entryId!])!;
  assert.match(experiment.messages.join(' '), /быстр.*вывод|вывод.*быстр/i);
  assert.equal(experiment.entryId, lead.entryId);
  const questionIndex = cashier.entries.find((e) => e.id === lead.entryId)!.questions.indexOf('Кто вёл тест?');
  const uncertain = decide(cashier, [{ id: 'ab-test', score: 0.72, questionIndex }], []);
  assert.notEqual(uncertain.messages[0], lead.messages[0]);
});
