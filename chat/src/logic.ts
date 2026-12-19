// Логика бота без зависимостей от Cloudflare: проверки, запретные темы, выбор ответа по близости.
// Бот ничего не генерирует — только отдаёт готовые ответы из базы.

import { countQuestion, followUp, lastSubject, reactions, timePrompt, topicFor } from './dialogue.ts';

/** answer и variants — разные формулировки одного ответа; draft — додумано, ждёт проверки Никиты */
export type Entry = {
  id: string;
  questions: string[];
  answer: string[];
  variants?: string[][];
  /** Самостоятельное резюме для просьбы ответить кратко или для двух вопросов сразу. */
  brief?: string;
  /** Объяснение без профессиональных терминов по просьбе посетителя. */
  plain?: string[];
  /** Точный ответ на отдельный вопрос внутри темы. Ключ совпадает со строкой из questions. */
  specific?: Record<string, string[]>;
  related: string[];
  starter: boolean;
  draft?: boolean;
  common?: boolean;
  telegram?: boolean;
};
export type Kb = { caseId: string; entries: Entry[] };
/** Векторы формулировок: для каждой записи — по вектору на вопрос, в том же порядке */
export type KbVectors = Record<string, ArrayLike<number>[]>;
type Match = { score: number; questionIndex?: number };

export type Status = 'answer' | 'clarify' | 'personal' | 'blocked' | 'limited';
export type Suggestion = { id: string; text: string };
type QuestionContext = { caseId: string; id: string; questionIndex: number; pending?: boolean };
export type Reply = { status: Status; context?: QuestionContext; messages: string[]; suggestions: Suggestion[]; entryId?: string; score?: number; telegram?: boolean };

export const MAX_LEN = 200;
export const ANSWER_AT = 0.75;
/** Ниже — «спросите лично»: на посторонние вопросы (учёба, хобби) близость доходит до 0,68 */
export const CLARIFY_AT = 0.7;
/** Похожесть на пример запретной темы, с которой вопрос уходит в «спросите лично» */
export const FORBIDDEN_AT = 0.72;

export const TEXT = {
  personal: ['Здесь у меня нет готового ответа', 'Это лучше обсудить с Никитой лично'],
  limited: ['Чат сейчас недоступен'],
  blocked: ['Задайте вопрос словами, пожалуйста'],
};

export type Rng = () => number;
const pick = <T>(list: T[], rng: Rng): T => list[Math.floor(rng() * list.length) % list.length];
/** При повторном вопросе показываем следующую формулировку той же записи. */
function answerText(entry: Entry, asked: string[], questionIndex?: number): string[] {
  if (questionIndex !== undefined) {
    const specific = entry.specific?.[entry.questions[questionIndex]];
    if (specific) return specific;
  }
  const forms = [entry.answer, ...(entry.variants ?? [])];
  const times = asked.filter((id) => id === entry.id).length;
  return forms[times % forms.length];
}

/** Убирает HTML и управляющие символы, схлопывает пробелы */
export function clean(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function emojiReaction(text: string): string | undefined {
  if (/^👋[\p{Emoji_Modifier}\uFE0F]*$/u.test(text)) return 'Привет';
  if (/^🙏[\p{Emoji_Modifier}\uFE0F]*$/u.test(text)) return 'Спасибо';
  if (/^(?:👍|👌|👏|❤|🔥)[\p{Emoji_Modifier}\uFE0F]*$/u.test(text)) return 'Круто';
  return undefined;
}

/** Разрешаем отдельные реакции без букв, остальной пустой ввод не отправляем на поиск. */
export function validInput(text: string): boolean {
  return text.length > 0 && text.length <= MAX_LEN && (/\p{L}/u.test(text) || !!emojiReaction(text));
}

// Запретные темы: зарплата и офферы, названия брендов и компании, команда и коллеги, этика iGaming.
// Слова ищутся по началу слова, регистр не важен.
const FORBIDDEN_WORDS = [
  'зарплат', 'зп', 'оклад', 'оффер', 'офер', 'вилк', 'сколько получа', 'сколько зарабат', 'сколько тебе платят', 'сколько платят', 'salary', 'offer',
  '1win', 'ванвин', 'jetton', 'tonplay', 'назови компан', 'назови бренд', 'название компан', 'название бренд', 'название продукт',
  'какая компан', 'какой компан', 'в какой компан', 'где работа', 'работодател', 'company',
  'коллег', 'тимлид', 'ладил', 'ладишь', 'поладил', 'отношения в команде', 'отношения с', 'руководител', 'начальник', 'конфликт', 'уволи', 'увольн', 'атмосфер',
  'этик', 'этичн', 'мораль', 'казино', 'азарт', 'гемблинг', 'лудоман', 'зависимост', 'букмекер', 'gambling', 'casino',
];
// В словах нет спецсимволов регулярных выражений, поэтому их можно склеить как есть
const WORD_RE = new RegExp('(^|[^\\p{L}\\d])(' + FORBIDDEN_WORDS.join('|') + ')', 'iu');

export function forbiddenByWords(text: string): boolean {
  return WORD_RE.test(text);
}

/** Примеры вопросов на запретные темы — с ними сравнивается вектор вопроса */
export const FORBIDDEN_EXAMPLES = [
  'Сколько ты зарабатываешь?',
  'Какая у тебя зарплата?',
  'Какой оффер ты ждёшь?',
  'В какой компании ты работаешь?',
  'Как называется продукт?',
  'Назови бренд',
  'Какие отношения в команде?',
  'Что ты думаешь о своём руководителе?',
  'Почему ушли коллеги?',
  'Как ты ладил с руководителем?',
  'Были ли споры с лидом?',
  'Нормально ли работать в азартных играх?',
  'Тебе не стыдно делать казино?',
  'Это этично — помогать людям проигрывать деньги?',
];

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Запоминаем, какой именно вопрос оказался ближе всего внутри темы. */
export function rank(vector: ArrayLike<number>, vectors: KbVectors) {
  return Object.entries(vectors)
    .map(([id, list]) => {
      const scores = list.map((v) => cosine(vector, v));
      const score = Math.max(...scores);
      return { id, score, questionIndex: scores.indexOf(score) };
    })
    .sort((a, b) => b.score - a.score);
}

const suggestion = (e: Entry): Suggestion => ({ id: e.id, text: e.questions[0] });

/** До двух связанных вопросов, кроме уже заданных */
export function relatedOf(kb: Kb, entry: Entry, asked: string[]): Suggestion[] {
  return entry.related
    .filter((id) => !asked.includes(id))
    .map((id) => kb.entries.find((e) => e.id === id))
    .filter((e): e is Entry => !!e && !e.draft)
    .slice(0, 2)
    .map(suggestion);
}

export function starters(kb: Kb): Suggestion[] {
  return kb.entries.filter((e) => e.starter && !e.draft).slice(0, 3).map(suggestion);
}

export function answerOf(kb: Kb, entry: Entry, asked: string[], match?: Match, rng: Rng = Math.random): Reply {
  const score = match?.score;
  if (entry.draft) return personal(score, rng);
  const questionIndex = match?.questionIndex;
  const context = questionIndex === undefined ? undefined : { caseId: kb.caseId, id: entry.id, questionIndex };
  return {
    status: 'answer', messages: answerText(entry, asked, questionIndex), telegram: entry.telegram,
    suggestions: relatedOf(kb, entry, [...asked, entry.id]), entryId: entry.id, score, context,
  };
}

export const personal = (score?: number, rng: Rng = Math.random): Reply => ({ status: 'personal', messages: [pick(TEXT.personal, rng)], suggestions: [], score });
export const limited = (): Reply => ({ status: 'limited', messages: [TEXT.limited[0]], suggestions: [] });
export const blocked = (rng: Rng = Math.random): Reply => ({ status: 'blocked', messages: [pick(TEXT.blocked, rng)], suggestions: [] });

const questionKey = (text: string) => text.toLowerCase().replaceAll('ё', 'е')
  .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, ' ').replace(/[,!?.…:]+/g, ' ').replace(/\s+/g, ' ').trim();
const restricted = new Set(FORBIDDEN_EXAMPLES.map(questionKey));
type Exact = { entry: Entry; questionIndex: number };
const indexes = new WeakMap<Kb, Map<string, Exact>>();

// База загружается один раз на весь срок жизни Worker.
function questionsOf(kb: Kb): Map<string, Exact> {
  let index = indexes.get(kb);
  if (!index) {
    index = new Map();
    for (const entry of kb.entries) {
      for (const [questionIndex, q] of entry.questions.entries()) index.set(questionKey(q), { entry, questionIndex });
    }
    indexes.set(kb, index);
  }
  return index;
}

/** Убираем только вводные слова. Отдельное приветствие остаётся самостоятельным вопросом. */
export function questionBody(text: string): string {
  const body = text
    .replace(/^(?:никита[,!\s]+)?(?:привет(?:ствую)?|здравствуй(?:те)?|добрый (?:день|вечер)|доброе утро|спасибо(?=[,!.?]))[,!.?\s👋]+/iu, '')
    .replace(/^никита(?:[,!\s]+|$)/iu, '')
    .replace(/^(?:а |и )?(?:подскажите|подскажи|скажите|скажи|можешь подсказать)[,!.?\s]+/iu, '')
    .replace(/^(?:можешь|можете) рассказать /iu, 'расскажи ')
    .replace(/^нет[,!\s]+(?=про )/iu, '')
    .replace(/^(?:нет[,!\s]+)?я (?:имел[аи]? в виду |спрашивал[аи]? |(?=про ))/iu, '')
    .replace(/^(?:понятно|хорошо|ок)[,!.?]+\s*/iu, '')
    .replace(/^пожалуйста[,!.?\s]+/iu, '')
    .replace(/[,\s]+пожалуйста[!?.,\s]*$/iu, '')
    .trim();
  return /\p{L}/u.test(body) ? body : text;
}

const plainRequest = /^(?:(?:я )?не понял[а]? |непонятно )?(?:(?:можно|давай|объясни|объясните|расскажи|скажи|можешь объяснить|можешь рассказать|если) )?(?:проще|попроще|без (?:терминов|жаргона)|простыми словами|по простому|по-простому)(?: |$)/;
const confused = /^(?:(?:я )?не понял[а]?|ничего не понял[а]?|непонятно|что это значит|это как|что это такое|как это понять)$/;

const briefRequest = /^(?:(?:можно|давай|если|скажи|расскажи) )?(?:коротко|кратко|покороче|вкратце|в двух словах|одним предложением)(?: |$)/;

/** Принимаем только ссылки на опубликованные вопросы текущего кейса. */
function previousQuestion(kb: Kb, asked: string[], value: unknown): QuestionContext | undefined {
  if (!value || typeof value !== 'object') return;
  const { caseId, id, questionIndex, pending } = value as Partial<QuestionContext>;
  if (caseId !== kb.caseId || typeof id !== 'string' || typeof questionIndex !== 'number' || !Number.isInteger(questionIndex)) return;
  const entry = kb.entries.find((e) => e.id === id && !e.draft);
  if (!entry?.questions[questionIndex]) return;
  if (pending === true) {
    if (entry.common) return;
    return { caseId, id, questionIndex, pending: true };
  }
  if (id === lastSubject(asked)) return { caseId, id, questionIndex };
}

function clarification(kb: Kb, entry: Entry, match: Match, prompt?: string): Reply {
  const readable = (q: string) => q?.endsWith('?') && q.length <= 50;
  let questionIndex = match.questionIndex ?? 0;
  if (!prompt && !readable(entry.questions[questionIndex])) questionIndex = entry.questions.findIndex(readable);
  if (questionIndex < 0 || entry.draft || entry.common) return personal(match.score);
  return {
    status: 'clarify', suggestions: [], entryId: entry.id, score: match.score,
    messages: prompt ? [prompt] : ['Уточню, вы об этом?', '«' + entry.questions[questionIndex] + '»'],
    context: { caseId: kb.caseId, id: entry.id, questionIndex, pending: true },
  };
}

function singleReply(kb: Kb, text: string, asked: string[], context?: QuestionContext, compact = false): Reply | undefined {
  const raw = questionKey(text);
  const body = questionKey(questionBody(text)).replace(/^(?:а|и) /, '');
  const basic = body.replace(plainRequest, '').replace(/ (?:простыми словами|без терминов)$/, '');
  const plain = body !== basic || confused.test(body);
  const subject = plain ? basic.replace(/^(?:объясни|расскажи) /, '') : basic;
  const key = confused.test(body) ? '' : subject.replace(briefRequest, '');
  if (forbiddenByWords(text) || restricted.has(raw) || restricted.has(key)) return personal();
  const index = questionsOf(kb);
  let exact = index.get(raw) ?? index.get(key) ?? index.get(countQuestion(kb.caseId, key) ?? '');
  if (exact?.entry.draft) return personal();

  const previous = context && kb.entries.find((e) => e.id === context.id);
  if (previous && context?.pending && /^(?:да|да верно|да именно|да все верно|именно|верно|точно|ага|угу|давай|все верно|да расскажи|расскажи)$/.test(key)) {
    return answerOf(kb, previous, asked, { score: 1, questionIndex: context.questionIndex });
  }
  if (context && previous && !context.pending && !key && body && !plain) {
    exact = { entry: previous, questionIndex: context.questionIndex };
  }
  const prior = previous && context && !context.pending ? previous.questions[context.questionIndex] : '';
  const continuation = followUp(kb.caseId, key, asked, prior);
  if (continuation) exact = index.get(questionKey(continuation)) ?? exact;
  if (!exact && !compact) {
    const time = timePrompt(kb.caseId, key);
    const target = time && index.get(questionKey(time.question));
    if (time && target) return clarification(kb, target.entry, { score: 1, questionIndex: target.questionIndex }, time.prompt);
  }

  // «Что в итоге?» может относиться к эксперименту, а «если коротко?» — к предыдущей теме.
  const short = key.replace(/[‐‑–—-]/g, ' ').replace(/\s+/g, ' ')
    .replace(/(^| )[аa][ /]?[бbв](?= |$)/g, '$1a/b');
  const contextual = !continuation && asked.length && ['more-detail', 'growth-proof', 'result'].includes(exact?.entry.id ?? '');
  let entry = exact?.entry;
  if (!entry || contextual) {
    const topic = !key && body ? lastSubject(asked) ?? 'what-is' : topicFor(kb.caseId, short, asked);
    entry = kb.entries.find((e) => e.id === topic && !e.draft) ?? entry;
  }
  if (!entry) return undefined;
  const questionIndex = exact?.entry === entry ? exact.questionIndex : undefined;
  const reply = answerOf(kb, entry, asked, { score: 1, questionIndex });
  if (reactions.has(entry.id)) reply.context = context?.pending ? undefined : context;
  if (plain && entry.plain && !compact) {
    reply.messages = entry.plain;
  } else if (compact || body !== key) {
    // В частном ответе первая фраза уже отвечает на вопрос, резюме всей темы может быть не к месту.
    const specific = questionIndex !== undefined && entry.specific?.[entry.questions[questionIndex]];
    if (specific) reply.messages = [specific[0]];
    else if (entry.brief) reply.messages = [entry.brief];
  }
  return reply;
}

/** Вопросы одной записи со словом «и» не разделяем. Пару собираем только из двух известных ответов. */
export function directReply(kb: Kb, text: string, asked: string[], inputContext?: unknown): Reply | undefined {
  const context = previousQuestion(kb, asked, inputContext);
  const reaction = emojiReaction(text);
  const normalized = reaction && context?.pending && text.startsWith('👍') ? 'Да' : reaction ?? text;
  const whole = singleReply(kb, normalized, asked, context);
  if (whole) return whole;
  const body = questionBody(text).replace(/[?!.]+$/, '');
  const parts = /[?;]/.test(body) ? body.split(/[?;]+\s*/) : body.split(/,?\s+(?:и|а)\s+/iu);
  if (parts.length !== 2 || parts.some((part) => !part.trim())) return undefined;
  const first = singleReply(kb, parts[0], asked, context, true);
  const second = singleReply(kb, parts[1], first?.entryId ? [...asked, first.entryId] : asked, first?.context, true);
  if (first?.status === 'personal' || second?.status === 'personal') return personal();
  if (!first || !second || !first.entryId || !second.entryId) return undefined;
  const messages = [...new Set([...first.messages, ...second.messages])];
  if (messages.length > 3) return undefined;
  const subject = reactions.has(second.entryId) ? first : second;
  return { ...subject, messages, telegram: first.telegram || second.telegram };
}

/** Решение по близости: уверенно — ответ; близко — уточняем тему до ответа; иначе — «спросите лично» */
export function decide(kb: Kb, ranked: (Match & { id: string })[], asked: string[], rng: Rng = Math.random): Reply {
  const best = ranked[0];
  if (!best || best.score < CLARIFY_AT) return personal(best?.score, rng);
  // Если ближе всего черновик, не подменяем его менее подходящим ответом.
  const entry = kb.entries.find((e) => e.id === best.id);
  if (!entry || entry.draft) return personal(best.score, rng);
  if (best.score >= ANSWER_AT) return answerOf(kb, entry, asked, best, rng);
  // Болтовня и общие вопросы (возраст, город, привет) — только при уверенном совпадении: «если я правильно понял: 26 лет» на вопрос о росте звучит нелепо
  if (entry.common) return personal(best.score, rng);
  return clarification(kb, entry, best);
}

/** Скрываем контакты перед поиском, записью в журнал и отправкой сводки. */
export function scrub(text: string): string {
  return text
    .replace(/(?:https?:\/\/|www\.)\S+/giu, '[скрыто]')
    .replace(/[\p{L}\p{M}\p{N}_.+%-]+@(?:[\p{L}\p{M}\p{N}_-]+(?:\.[\p{L}\p{M}\p{N}_-]+)*|\[скрыто\])/gu, '[скрыто]')
    .replace(/(?:[\p{L}\p{M}\p{N}_-]+\.)+(?:\p{L}{2,63}|xn--[\w-]+)(?![\p{L}\p{N}-])(?::\d+)?(?:[/?#]\S*)?/giu, '[скрыто]')
    .replace(/@[\p{L}\p{N}_]{3,}/gu, '[скрыто]')
    .replace(/\+?\(?\d(?:[\s().\p{Pd}]*\d){6,}/gu, '[скрыто]');
}
