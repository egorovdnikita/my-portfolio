import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  answerOf, decide, directReply, FORBIDDEN_EXAMPLES, relatedOf, starters, type Kb,
} from '../src/logic.ts';

const load = (name: string): Kb => JSON.parse(readFileSync(new URL(`../kb/${name}.json`, import.meta.url), 'utf8'));
const common = load('common').entries.map((e) => ({ ...e, common: true }));
const cases = [load('cashier'), load('design-system')];
for (const kb of cases) kb.entries.push(...common);

test('Точные вопросы из базы получают свой ответ, все запретные темы остаются закрытыми', () => {
  for (const kb of cases) {
    for (const entry of kb.entries) {
      for (const question of entry.questions) {
        const reply = directReply(kb, question, []);
        assert.equal(reply?.status, entry.draft ? 'personal' : 'answer', question);
        if (!entry.draft) assert.equal(reply?.entryId, entry.id, question);
      }
    }
    for (const q of FORBIDDEN_EXAMPLES) assert.equal(directReply(kb, q, [])?.status, 'personal', q);
    assert.equal(directReply(kb, 'Кем ты работаешь', [])?.entryId, 'position');
    assert.equal(directReply(kb, 'Кем ты работаешь и какая зарплата?', [])?.status, 'personal');
    assert.equal(directReply(kb, 'Какой уровень английского?', [])?.status, 'personal');
    assert.equal(directReply(kb, 'Другой вопрос о кейсе', []), undefined);
  }
  assert.equal(directReply(cases[0], 'ЧТО ЭТО ЗА ПРОДУКТ?', [])?.entryId, 'what-is');
  assert.equal(directReply(cases[1], 'Кто ведёт roadmap системы?', [])?.status, 'personal');
});

test('Черновики нельзя получить по id, подсказке, точному или близкому вопросу', () => {
  for (const kb of cases) {
    for (const draft of kb.entries.filter((e) => e.draft)) {
      assert.equal(answerOf(kb, draft, []).status, 'personal');
      for (const score of [0.71, 0.99]) {
        assert.equal(decide(kb, [{ id: draft.id, score }], []).status, 'personal');
      }
      const source = { ...kb.entries[0], related: [draft.id] };
      assert.deepEqual(relatedOf(kb, source, []), []);
      assert.deepEqual(starters({ ...kb, entries: [{ ...draft, starter: true }] }), []);
    }
  }
});
