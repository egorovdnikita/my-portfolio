import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { topicFor } from '../src/dialogue.ts';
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

test('Приветствие, частицы и короткие вопросы не меняют тему и не открывают черновики', () => {
  for (const kb of cases) {
    for (const [q, id] of [
      ['Привет! Подскажи, пожалуйста, какая у тебя была роль?', 'role'],
      ['Здравствуйте 👋 За что ты отвечал?', 'role'],
      ['Никита, привет! Можешь рассказать про проект?', 'what-is'],
      ['С кем ты работал?', 'team'],
      ['А что было сложнее всего?', 'hardest'],
      ['Расскажи про этот кейс, пожалуйста', 'what-is'],
      ['Спасибо большое!', 'thanks'],
      ['Кто мне отвечает?', 'who'],
      ['Как связаться с Никитой?', 'contact'],
      ['Можно подробнее?', 'more-detail'],
      ['А почему?', 'more-detail'],
    ]) assert.equal(directReply(kb, q, [])?.entryId, id, q);

    for (const q of ['Какая роль в фильме?', 'Метрики погоды', 'Расскажи про цены на билеты']) {
      assert.equal(directReply(kb, q, ['role']), undefined, q);
    }
    for (const q of [...FORBIDDEN_EXAMPLES, ...kb.entries.filter((e) => e.draft).flatMap((e) => e.questions)]) {
      const reply = directReply(kb, 'Добрый день! Подскажите, пожалуйста, ' + q, ['role']);
      assert.equal(reply?.status, 'personal', q);
      assert.equal(reply.entryId, undefined);
    }
  }
});

test('Вопросы про итог, пример и детали относятся к последней теме в текущем кейсе', () => {
  const [cashier, design] = cases;
  const conversation = (kb: Kb, turns: string[][]) => {
    const asked: string[] = [];
    for (const [q, expected] of turns) {
      const reply = directReply(kb, q, asked);
      assert.equal(reply?.entryId, expected, q);
      assert.ok(reply.messages.length && !kb.entries.find((e) => e.id === expected)?.draft);
      asked.push(reply.entryId);
    }
  };
  conversation(cashier, [
    ['Привет! Расскажи про A/B-тест', 'ab-test'], ['А подробнее?', 'ab-variants'],
    ['Что в итоге?', 'ab-result'], ['А дальше?', 'after-ab'],
    ['Какая твоя роль?', 'role'], ['Можно подробнее?', 'scope'], ['Приведи пример', 'error-states'],
  ]);
  conversation(cashier, [
    ['АБ-тест', 'ab-test'], ['А чем всё закончилось?', 'ab-result'],
    ['Результаты проекта', 'growth-proof'], ['Как измеряли?', 'rollout'],
  ]);
  conversation(design, [
    ['Архитектура', 'architecture'], ['А зачем?', 'why-layers'], ['Например?', 'brand-mode'],
    ['Токены', 'tokens'], ['Можно подробнее?', 'color-layers'], ['А пример?', 'semantic'],
    ['Что в итоге?', 'result'], ['Как измеряли?', 'measure'],
  ]);
  assert.equal(directReply(cashier, 'Что в итоге?', [])?.entryId, 'growth-proof');
  assert.equal(directReply(design, 'А подробнее?', ['ab-test'])?.entryId, 'more-detail');
  assert.equal(directReply(cashier, 'А подробнее?', ['scope', 'role'])?.entryId, 'more-detail');
});

test('Повторный ответ меняет формулировку, а приглашение написать лично сопровождает ссылка', () => {
  for (const kb of cases) {
    const first = directReply(kb, 'За что ты отвечал?', [])!;
    const second = directReply(kb, 'Твоя роль', [first.entryId!])!;
    assert.equal(second.entryId, 'role');
    assert.notDeepEqual(first.messages, second.messages);
    assert.ok(!first.telegram);
    for (const q of ['Как с тобой связаться?', 'Готов к интервью?', 'Берёшь фриланс?', 'Готов к тестовому?']) {
      assert.equal(directReply(kb, q, [])?.telegram, true, q);
    }
    for (const entry of kb.entries.filter((e) => !e.draft)) {
      const copy = [entry.answer, ...(entry.variants ?? [])].flat().join(' ');
      if (/лично|на созвоне/i.test(copy)) assert.equal(answerOf(kb, entry, []).telegram, true, entry.id);
      if (entry.telegram) assert.doesNotMatch(copy, /Telegram/i, entry.id);
    }
  }
});

test('Все продолжения ведут к доступным ответам из того же кейса', () => {
  for (const kb of cases) {
    const published = new Set(kb.entries.filter((e) => !e.draft).map((e) => e.id));
    for (const id of published) {
      for (const prompt of ['подробнее', 'например', 'почему', 'что в итоге', 'как измеряли']) {
        const next = topicFor(kb.caseId, prompt, [id]);
        assert.ok(next && published.has(next), `${kb.caseId} · ${id} → ${prompt} → ${next}`);
      }
    }
  }
});

test('Благодарность сохраняет тему, а поправка меняет её', () => {
  const [cashier, design] = cases;
  assert.equal(directReply(cashier, 'А что в итоге?', ['ab-test', 'thanks'])?.entryId, 'ab-result');
  assert.equal(directReply(design, 'А подробнее?', ['role', 'cool', 'ok'])?.entryId, 'designops');
  assert.equal(directReply(design, 'Нет, я про команду', ['process'])?.entryId, 'team');
  assert.equal(directReply(design, 'Я имела в виду архитектуру', ['team'])?.entryId, 'architecture');
  assert.equal(directReply(cashier, 'Нет, я про сроки', ['team'])?.entryId, 'period');
  assert.equal(directReply(design, 'Нет, я про курс доллара', ['team']), undefined);
});

test('Краткий ответ сохраняет суть и не обрывает фразу на полуслове', () => {
  for (const kb of cases) {
    const summary = directReply(kb, 'В двух словах, что это за проект?', [])!;
    assert.deepEqual(summary.messages, [kb.entries.find((e) => e.id === 'what-is')!.brief]);
    for (const entry of kb.entries.filter((e) => e.brief)) {
      assert.ok(!entry.draft && entry.brief!.trim().length > 0 && entry.brief!.length <= 52, entry.id);
      assert.doesNotMatch(entry.brief!, /1win|jetton|tonplay|https?:|@|\n|Telegram/i);
      const shorter = directReply(kb, 'А если коротко?', [entry.id, 'thanks']);
      assert.deepEqual(shorter?.messages, [entry.brief], entry.id);
    }
  }
  assert.match(directReply(cases[0], 'Кратко, кто вёл тест?', [])!.messages[0], /дизайнер/);
});

test('Два вопроса получают два ответа по порядку, уточнение относится ко второму', () => {
  const [cashier, design] = cases;
  for (const kb of cases) {
    const pair = directReply(kb, 'Привет! Какая была задача и что в итоге?', [])!;
    const result = kb === cashier ? 'growth-proof' : 'result';
    assert.deepEqual(pair.messages, ['goal', result].map((id) => kb.entries.find((e) => e.id === id)!.brief));
    assert.equal(pair.entryId, result);
    assert.equal(directReply(kb, 'А как измеряли?', [pair.entryId])?.entryId, kb === cashier ? 'rollout' : 'measure');
    for (const q of ['Кем ты работаешь? Какая у тебя зарплата?', 'Какая была цель и какой уровень английского?', 'Какой уровень английского? Кто был в команде?']) {
      assert.equal(directReply(kb, q, [])?.status, 'personal', q);
    }
    assert.equal(directReply(kb, 'В чём была проблема и кто выиграл чемпионат?', []), undefined);
  }
  const experiment = directReply(cashier, 'Кто вёл тест? И что в итоге?', [])!;
  assert.match(experiment.messages[0], /дизайнер/);
  assert.match(experiment.messages[1], /бесплатный вывод/);
  assert.equal(experiment.entryId, 'ab-result');
  const scale = directReply(cashier, 'Сколько способов оплаты и сколько валют поддерживает?', [])!;
  assert.match(scale.messages[0], /40/);
  assert.match(scale.messages[1], /8 валют/);
  assert.equal(directReply(design, 'Сколько брендов и стран?', [])?.entryId, 'scale');
  assert.equal(directReply(design, 'Что такое Базис и Лицей?', [])?.entryId, 'rostelecom-cases');
  assert.equal(directReply(design, 'Твоя роль и как связаться?', [])?.telegram, true);
});

test('Вопрос о количестве в Figma или в кассе сохраняет предмет подсчёта', () => {
  const [cashier, design] = cases;
  for (const [q, matcher] of [
    ['А сколько всего коллекций переменных в Figma?', /семь коллекций/i],
    ['Сколько у вас в фигме переменных?', /348 переменных/],
    ['Подскажи, сколько у вас всего базовых компонентов в дизайн-системе?', /25 базовых/],
    ['Сколько сейчас брендов в системе?', /четыре бренда/],
    ['У вас сколько было дизайнеров?', /пять дизайнеров/],
    ['Сколько слоёв в дизайн системе?', /три слоя/i],
  ] as const) {
    assert.match(directReply(design, q, ['tokens'])!.messages[0], matcher, q);
  }
  for (const [q, matcher] of [
    ['Сколько всего способов оплаты в кассе?', /40/],
    ['Сколько валют у вас в кассе?', /8 валют/],
    ['Сколько экранов ты нарисовал для кассы?', /900/],
  ] as const) {
    assert.match(directReply(cashier, q, [])!.messages[0], matcher, q);
  }
  assert.equal(directReply(design, 'Сколько сейчас стоит Figma?', [])?.status, 'personal');
  assert.equal(directReply(design, 'Сколько стоит создание компонентов в Figma?', []), undefined);
  assert.equal(directReply(design, 'Сколько всего коллекций книг?', []), undefined);
  assert.equal(directReply(cashier, 'Сколько переменных в Figma?', []), undefined);
});

test('После просьбы объяснить проще бот раскрывает ту же тему на понятном примере', () => {
  for (const kb of cases) {
    for (const entry of kb.entries.filter((e) => e.plain)) {
      const lines = entry.plain!;
      assert.ok(!entry.draft && lines.length >= 1 && lines.length <= 3, entry.id);
      assert.notDeepEqual(lines, entry.answer);
      for (const line of lines) {
        assert.ok(line.trim().length && line.length <= 52, line);
        assert.doesNotMatch(line, /1win|jetton|tonplay|https?:|@|[ВB]1\b/i);
      }
      const reply = directReply(kb, 'Не понял, объясни проще', [entry.id, 'thanks'])!;
      assert.equal(reply.entryId, entry.id);
      assert.deepEqual(reply.messages, lines);
    }
    for (const draft of kb.entries.filter((e) => e.draft)) {
      const q = 'Объясни простыми словами, ' + draft.questions[0];
      assert.equal(directReply(kb, q, ['role'])?.status, 'personal', q);
    }
  }
  const [cashier, design] = cases;
  assert.match(directReply(cashier, 'А попроще?', ['unique-amount'])!.messages.join(' '), /2 014/);
  for (const q of ['Объясни токены простыми словами', 'Что такое токены без терминов?', 'Объясни проще, что такое токены']) {
    assert.deepEqual(directReply(design, q, [])?.messages, design.entries.find((e) => e.id === 'tokens')!.plain, q);
  }
  assert.equal(directReply(design, 'Что это значит?', ['architecture'])?.entryId, 'architecture');
});

test('Разговорные вопросы о портфолио и опыте получают ответ без поиска', () => {
  for (const kb of cases) {
    for (const [q, id] of [
      ['Где учился?', 'education'], ['Какой стек фронтенда?', 'tech-stack'],
      ['Ссылка на прод?', 'prod'], ['Есть работы на Behance?', 'portfolio'],
      ['Сколько это заняло времени?', 'period'], ['Ты это делал один?', 'team'],
    ]) assert.equal(directReply(kb, q, [])?.entryId, id, q);
    assert.equal(directReply(kb, 'Где учился мой друг?', []), undefined);
  }
});

function conversation(kb: Kb) {
  let asked: string[] = [];
  let context: unknown;
  return (text: string) => {
    const reply = directReply(kb, text, asked, context);
    assert.ok(reply, text);
    if (!reply.context?.pending) asked = reply.entryId ? [...asked, reply.entryId].slice(-6) : [];
    context = reply.context;
    return reply;
  };
}

test('Уточнение по времени требует подтверждения и принимает поправку вместо «да»', () => {
  const ask = conversation(cases[0]);
  const check = ask('А сколько это занимает?');
  assert.equal(check.status, 'clarify');
  assert.match(check.messages[0], /срок вывода/);
  assert.equal(check.context?.pending, true);
  assert.doesNotMatch(check.messages.join(' '), /120/);
  const yes = ask('Да, верно');
  assert.equal(yes.entryId, 'payout-time');
  assert.match(yes.messages.join(' '), /120/);
  assert.ok(!yes.context?.pending);
  const correct = conversation(cases[0]);
  correct('Сколько ждать?');
  assert.match(correct('Нет, про реквизиты').messages.join(' '), /90 секунд/);
  const ds = conversation(cases[1]);
  assert.match(ds('Сколько по времени?').messages.join(' '), /запуска нового бренда/);
  assert.match(ds('👍').messages.join(' '), /1–2 недели/);
});

test('Слабое совпадение уточняется до выдачи именно того ответа, который подтвердили', () => {
  const kb = cases[0];
  const entry = kb.entries.find((e) => e.id === 'ab-test')!;
  const q = 'Кто вёл тест?';
  const questionIndex = entry.questions.indexOf(q);
  const check = decide(kb, [{ id: entry.id, score: 0.73, questionIndex }], []);
  assert.match(check.messages.join(' '), /Кто вёл тест/);
  assert.doesNotMatch(check.messages.join(' '), /дизайнер/);
  assert.ok(!check.telegram);
  assert.deepEqual(directReply(kb, 'Да!', [], check.context)?.messages, entry.specific![q]);
  assert.equal(directReply(kb, 'Нет', [], check.context)?.entryId, 'more-detail');
  assert.equal(directReply(kb, 'А какая у тебя зарплата?', [], check.context)?.status, 'personal');
  assert.equal(directReply(kb, 'Нет, я про команду', [], check.context)?.entryId, 'team');
});

test('Контекст из запроса нельзя использовать для доступа к черновику или ответу из другого кейса', () => {
  for (const kb of cases) {
    const base = { caseId: kb.caseId, id: 'role', questionIndex: 0, pending: true };
    for (const context of [
      ...kb.entries.filter((e) => e.draft).map((e) => ({ ...base, id: e.id })),
      { ...base, id: 'missing' }, { ...base, questionIndex: -1 }, { ...base, questionIndex: 0.5 },
      { ...base, questionIndex: 200 }, { ...base, caseId: 'another' }, null, 'role',
    ]) assert.equal(directReply(kb, 'Да', [], context)?.entryId, 'ok');
  }
});

test('Общие цифры кассы не приписываются тесту, даже после благодарности и реакции', () => {
  const ask = conversation(cases[0]);
  assert.equal(ask('Кто вёл тест? Спасибо!').entryId, 'ab-test');
  assert.match(ask('А если кратко?').messages[0], /дизайнер/);
  assert.equal(ask('Что в итоге?').entryId, 'ab-result');
  ask('👍');
  const numbers = ask('А в цифрах?').messages.join(' ');
  assert.match(numbers, /меньшинство/);
  assert.doesNotMatch(numbers, /15%|20–40%/);
  assert.match(ask('А результаты всего проекта?').messages.join(' '), /15%/);
});

test('Бот различает вопросы одной темы при просьбе привести детали', () => {
  const ask = conversation(cases[0]);
  ask('Сколько валют?');
  ask('Спасибо!');
  assert.equal(ask('Какие именно?').entryId, 'currencies');
  ask('Сколько способов оплаты?');
  assert.equal(ask('Какие именно?').entryId, 'methods-list');
  ask('Делали анимации?');
  assert.equal(ask('А подробнее?').entryId, 'codepen');
  ask('Сколько было экранов?');
  assert.equal(ask('А подробнее?').entryId, 'why-900');
  const ds = conversation(cases[1]);
  ds('Сколько коллекций?');
  assert.equal(ds('Перечисли').entryId, 'collections');
});
