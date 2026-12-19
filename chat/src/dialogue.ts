// Короткие реплики, которым не хватает контекста для поиска по смыслу.
// Для каждого перехода указан готовый ответ из того же кейса.
type Topic = { detail?: string; example?: string; why?: string; result?: string; measure?: string };
type Topics = Record<string, Topic>;

const cashier: Topics = {
  'what-is': { detail: 'problem', example: 'deposit-flow', why: 'goal' },
  role: { detail: 'scope', example: 'amount-copy' },
  scope: { detail: 'screens', example: 'error-states' },
  team: { detail: 'dev-work', example: 'ab-test' },
  process: { detail: 'screens', example: 'codepen' },
  screens: { detail: 'why-900', why: 'why-900', example: 'codepen' },
  problem: { detail: 'requisites-wait', example: 'method-down', why: 'provider-vs-cashier' },
  goal: { detail: 'metrics-list', why: 'top-complaints', example: 'unique-amount' },
  research: { detail: 'top-complaints', example: 'money-gone' },
  'top-complaints': { detail: 'money-gone', example: 'wrong-network', why: 'money-gone' },
  hardest: { detail: 'requisites-wait', example: 'method-down', why: 'provider-limits' },
  'deposit-flow': { detail: 'unique-amount', why: 'bank-transfers', example: 'payment-rules' },
  'unique-amount': { detail: 'manual-check', why: 'money-gone', example: 'amount-copy' },
  'requisites-wait': { detail: 'method-down', why: 'requisites-why' },
  'withdraw-flow': { detail: 'withdraw-info', example: 'kyc' },
  'payout-time': { detail: 'ab-variants', why: 'ab-result' },
  'ab-test': { detail: 'ab-variants', example: 'ab-honest', why: 'commission-what', result: 'ab-result', measure: 'ab-result' },
  'ab-variants': { detail: 'ab-result', example: 'ab-honest', why: 'commission', result: 'ab-result', measure: 'ab-result' },
  commission: { detail: 'ab-variants', result: 'ab-result' },
  'ab-result': { detail: 'after-ab', example: 'ab-variants', result: 'after-ab' },
  'after-ab': { detail: 'payout-time', why: 'ab-result' },
  rollout: { detail: 'growth-proof', why: 'rollout-why' },
  'growth-proof': { detail: 'tickets-range', measure: 'rollout' },
  'exact-numbers': { detail: 'tickets-range', measure: 'rollout' },
  'metrics-list': { detail: 'rollout', example: 'auto-share' },
};

const designSystem: Topics = {
  'what-is': { detail: 'architecture', example: 'brand-mode', why: 'problem' },
  role: { detail: 'designops', example: 'process' },
  team: { detail: 'lead-split', example: 'designops' },
  designops: { detail: 'process', example: 'task-preview' },
  problem: { detail: 'audit', example: 'duplicates', why: 'duplicates' },
  goal: { detail: 'architecture', why: 'problem', example: 'new-brand' },
  audit: { detail: 'ai-plugin', example: 'hardcode', why: 'problem' },
  'ai-plugin': { detail: 'detached', example: 'hardcode', why: 'problem' },
  architecture: { detail: 'foundation', why: 'why-layers', example: 'why-layers' },
  foundation: { detail: 'core-what', example: 'base-components', why: 'why-layers' },
  'core-what': { detail: 'product-layer', example: 'product-components', why: 'lower-only' },
  'why-layers': { detail: 'shared-vs-brand', example: 'brand-mode' },
  tokens: { detail: 'color-layers', example: 'semantic', why: 'brand-mode' },
  'color-layers': { detail: 'semantic', example: 'semantic' },
  'brand-mode': { detail: 'shared-vs-brand', example: 'typography', why: 'new-brand' },
  'code-link': { detail: 'storybook', why: 'figma-ahead' },
  process: { detail: 'code-link', example: 'task-preview' },
  hardest: { detail: 'migrated', example: 'old-vs-new', measure: 'adoption-metric' },
  adoption: { detail: 'migrated', example: 'old-vs-new', result: 'migrated', measure: 'adoption-metric' },
  migrated: { detail: 'adoption-metric', example: 'cashier-link', measure: 'adoption-metric' },
  'new-brand': { detail: 'launch-kit-what', example: 'cashier-link', why: 'no-new-dev' },
  result: { detail: 'measure', example: 'brand-before', why: 'no-new-dev' },
  measure: { detail: 'brand-before', example: 'adoption-metric' },
};

const common: Topics = {
  'about-me': { detail: 'experience', example: 'role' },
  experience: { detail: 'previous-ds-c', example: 'rostelecom' },
  'side-projects': { detail: 'about-site', example: 'about-site' },
  education: { detail: 'courses' },
  leadership: { detail: 'team', example: 'role' },
  rostelecom: { detail: 'rostelecom-cases' },
};

// Сравниваем всю реплику. Например, «роль в фильме» не должна совпадать с «роль».
const shortQuestions: [RegExp, string][] = [
  [/^(?:где (?:ты )?(?:учился|учился на дизайнера|получал образование)|какое образование|образование)$/, 'education'],
  [/^(?:какие (?:были )?курсы|где (?:ты )?изучал дизайн|как (?:ты )?учился дизайну)$/, 'courses'],
  [/^(?:(?:есть |где )?(?:еще )?(?:работы |кейсы )?на (?:behance|бехансе)|behance|беханс)$/, 'portfolio'],
  [/^(?:(?:где |есть )?ссылка на (?:прод|продукт|продакшн)|можно ссылку на прод)$/, 'prod'],
  [/^(?:стек|какой стек(?: фронтенда| сайта)?|на чем (?:написан|сделан) (?:этот )?сайт|какой фреймворк на фронте)$/, 'tech-stack'],
  [/^(?:ты (?:это )?делал один|один делал|делал один|ты один делал|кто помогал)$/, 'team'],
  [/^(?:расскажи (?:этот )?кейс|о проекте|о кейсе|что за (?:проект|кейс)|в чем суть|расскажи (?:про|о|об) (?:этот |этом )?(?:кейс|проект)е?)$/, 'what-is'],
  [/^(?:да|да все верно|верно|точно|все верно|теперь понятно)$/, 'ok'],
  [/^(?:нет|не то|не совсем|не об этом|не про это|ты не понял|я не про это)$/, 'more-detail'],
  [/^(?:ты (?:бот|человек) или (?:бот|человек)|бот|ты настоящий|кто отвечает|кто мне отвечает)$/, 'who'],
  [/^(?:что (?:у тебя )?можно спросить|что спросить|что умеешь)$/, 'what-can'],
  [/^(?:(?:какая (?:была )?)?(?:твоя |у тебя )?роль(?: в проекте)?|что (?:именно )?делал ты|что ты делал|(?:какой )?твой вклад|чем ты занимался|про (?:твою )?роль)$/, 'role'],
  [/^(?:команд[ау]|про команду|какая (?:была )?команда|с кем (?:ты )?работал|кто был в команде)$/, 'team'],
  [/^(?:цель|задач[ау]|про задачу|какая была задача|зачем нужен проект)$/, 'goal'],
  [/^(?:проблема|в чем была проблема|что было не так)$/, 'problem'],
  [/^(?:про сроки|сроки|сколько времени занял проект)$/, 'period'],
  [/^(?:процесс|ход работы|как (?:вы )?работали)$/, 'process'],
  [/^(?:что было (?:сложнее|труднее) всего|самое сложное|сложности)$/, 'hardest'],
  [/^(?:как (?:можно )?связаться(?: с (?:тобой|никитой))?|как (?:тебе написать|написать(?: тебе)?)|телеграм|telegram)$/, 'contact'],
  [/^(?:приветик|привет никита|никита привет|доброе утро|добрый вечер|доброй ночи|hi)$/, 'hi'],
  [/^(?:большое спасибо|спасибо (?:большое|за ответ|тебе)|спасиб[оа]+)$/, 'thanks'],
  [/^(?:о себе|кто такой никита|расскажи (?:немного )?о себе)$/, 'about-me'],
  [/^(?:опыт|опыт работы|сколько лет (?:ты )?в дизайне)$/, 'experience'],
  [/^(?:a\/b(?: тест)?|(?:расскажи )?про a\/b(?: тест)?|эксперимент|тест быстрого вывода)$/, 'ab-test'],
  [/^(?:(?:про )?пополнение|депозит|как пополнить (?:счет|баланс))$/, 'deposit-flow'],
  [/^(?:(?:про )?вывод|вывод денег|как вывести деньги)$/, 'withdraw-flow'],
  [/^(?:(?:про )?архитектур[ау]|слои|библиотеки|структура библиотек)$/, 'architecture'],
  [/^(?:токены|про токены|переменные|переменные в figma|что такое (?:токены|переменные))$/, 'tokens'],
  [/^(?:дизайн система|что такое дс)$/, 'what-is-ds'],
  [/^(?:аудит|аудит библиотек)$/, 'audit'],
  [/^(?:плагин|ai плагин)$/, 'ai-plugin'],
];

// «Спасибо» и «понятно» не меняют предмет разговора.
export const reactions = new Set(['thanks', 'ok', 'cool', 'hi']);
export const lastSubject = (asked: string[]) => asked.filter((id) => !reactions.has(id)).at(-1);

export function topicFor(caseId: string, key: string, asked: string[]): string | undefined {
  const isCashier = caseId === '1win-product';
  const last = lastSubject(asked) ?? '';
  const topic = (isCashier ? cashier : designSystem)[last] ?? common[last];
  const result = isCashier ? 'growth-proof' : 'result';
  if (/^(?:сколько (?:это )?заняло времени|как долго (?:шел|длился) проект)$/.test(key)) return 'period';
  if (isCashier && /^(?:зачем|почему) сумма (?:не круглая|некруглая)$/.test(key)) return 'unique-amount';
  if (isCashier && /^(?:ты )?делал только кассу$/.test(key)) return 'about-me';
  if (/^(?:что не удалось|какие (?:были )?ошибки|какие слабые стороны (?:проекта|кейса))$/.test(key)) return isCashier ? 'weak' : 'ds-mistake';
  if (/^(?:(?:какие |какой )?(?:результаты?|итоги?) (?:всего )?(?:проекта|кейса|работы)|что в итоге по проекту|про результаты?)$/.test(key)) return result;
  if (/^(?:что в итоге|какой результат|какие результаты|результаты?|итоги?|что получилось(?: в итоге)?|чем (?:все |это )?закончилось|чем все кончилось)$/.test(key)) {
    return topic?.result ?? result;
  }
  if (/^(?:как (?:это |вы )?(?:измеряли|мерили|считали|проверяли)|как измеряли результат|метрики|про метрики|какие метрики|как вы это измеряли)$/.test(key)) {
    return topic?.measure ?? (isCashier ? 'metrics-list' : 'measure');
  }
  if (/^(?:цифры|в цифрах|есть цифры|какие цифры)$/.test(key)) return 'exact-numbers';
  if (/^(?:расскажи (?:подробнее )?)?про дизайн систему$/.test(key) && !isCashier) return 'what-is';
  if (/^(?:решения|какие решения|как (?:ты |вы )?(?:решил[аи]? (?:проблему|ее|это)|(?:с этим )?справил(?:ся|ись)))$/.test(key)) {
    if (isCashier) return 'error-states';
    return last === 'hardest' ? 'adoption' : 'architecture';
  }
  if (/^с чего (?:вы |ты )?начал(?:и)?$/.test(key)) return isCashier ? 'research' : 'audit';
  if (isCashier && /^(?:чем закончился тест|результат теста|итог теста)$/.test(key)) return 'ab-result';
  if (/^(?:(?:расскажи (?:подробнее )?)?про кассу|касс[ау])$/.test(key)) return isCashier ? 'what-is' : 'cashier-link';
  let intent: 'detail' | 'why' | 'example' | undefined;
  if (/^(?:(?:можно |расскажи |чуть )?(?:поподробнее|подробнее|детальнее)|что еще|дальше|расскажи больше|как именно|в деталях|что было дальше)$/.test(key)) intent = 'detail';
  if (/^(?:почему|почему так|зачем|зачем это|для чего|почему именно так)$/.test(key)) intent = 'why';
  if (/^(?:например|как например|(?:приведи |можно |есть )?примеры?|покажи на примере)$/.test(key)) intent = 'example';
  if (intent) {
    const next = topic?.[intent];
    return next && !asked.includes(next) ? next : 'more-detail';
  }
  return shortQuestions.find(([pattern]) => pattern.test(key))?.[1];
}

// Уточнения вроде «всего» и «в Figma» не должны менять предмет подсчёта.
// Сопоставляем только полные фразы, чтобы не спутать число компонентов с их стоимостью.
const countNames = new Map([
  ['коллекций', 'коллекций переменных'],
  ['коллекций токенов', 'коллекций переменных'],
  ['переменных и коллекций', 'переменных'],
  ['коллекций и переменных', 'коллекций переменных'],
  ['токенов', 'токенов в системе'],
  ['компонентов', 'компонентов в системе'],
  ['слоев', 'слоев в системе'],
  ['брендов', 'брендов на системе'],
  ['макетов', 'макетов было'],
  ['экранов', 'было экранов'],
  ['методов оплаты', 'методов оплаты в кассе'],
  ['валют', 'валют поддерживает'],
]);

export function countQuestion(caseId: string, key: string): string | undefined {
  const match = /^(?:(?:у вас|у тебя) )?(?:сколько|какое количество|количество) (.+)$/.exec(key);
  if (!match) return undefined;
  const context = caseId === '1win-product'
    ? /(?:^| )(?:в кассе|для кассы)(?= |$)/g
    : /(?:^| )(?:в дизайн[ -]системе|в системе|в figma|в фигме)(?= |$)/g;
  const subject = match[1].replace(context, ' ')
    .replace(/(?:^| )(?:у вас|у тебя|всего|сейчас|было|есть|получилось|вы собрали|вы сделали|ты сделал|нарисовали|ты нарисовал)(?= |$)/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return 'сколько ' + (countNames.get(subject) ?? subject);
}
