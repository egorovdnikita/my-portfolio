// Размеры исходников резервируют место до загрузки. Дальше высоту задаёт сама картинка.
type FrameSize = { width: number; height: number };
type Slide = { src: string; alt: string };

export type CaseMedia =
  | ({ media: 'image' } & Slide & FrameSize)
  | ({ media: 'gallery'; background?: string; slides: Slide[] } & FrameSize)
  | ({ media: 'brands'; groups: { label: string; slides: Slide[] }[]; initial: number } & FrameSize)
  | ({ media: 'compare'; before: string; after: string; alt: string } & FrameSize);

/**
 * Секция-переписка: подпись по центру, вопрос справа, картинки и ответы слева (отступ 4px).
 */
export type CaseSection = {
  label: string;
  question: string;
  media?: CaseMedia[];
  answers: (string | { strong: string; rest?: string })[];
};

export type CaseStudy = {
  id: string;
  /** Анимированный эмодзи над заголовком, 128×128 */
  cover: Slide;
  title: string;
  lead: string;
  meta: { label: string; value: string }[];
  sections: CaseSection[];
};

const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;

export const BEHANCE = {
  basis: 'https://www.behance.net/gallery/199583107/sajt-rostelekom-bazis',
  lyceum: 'https://www.behance.net/gallery/207229405/rostelekom-licej-ekzameny',
};

const cashierSize = { width: 1720, height: 1024 };
const systemSize = { width: 1920, height: 1150 };

const cashier: CaseStudy = {
  id: '1win-product',
  cover: { src: asset('emoji-coin.webp'), alt: 'Монета' },
  title: 'Касса, которая не теряет платёж',
  lead: 'Пересобрал кассу iGaming-платформы: пополнение, вывод и история для фиата и крипты в одном модуле. Сбой провайдера больше не обрывает сценарий.',
  meta: [
    { label: 'Роль', value: 'Ведущий дизайнер' },
    { label: 'Команда', value: 'PM, BA и QA' },
    { label: 'Масштаб', value: '40+ методов' },
    { label: 'Период', value: '2025 — сейчас' },
  ],
  sections: [
    {
      label: 'Моя роль',
      question: 'Что ты делал в проекте?',
      answers: ['Спроектировал кассу целиком: депозит, вывод, история', 'Руководил A/B-тестом и вёл итерации до релиза'],
    },
    {
      label: 'Проблема',
      question: 'Почему сбой провайдера — это сбой продукта?',
      answers: [
        'Банки блокируют прямые платежи — только переводы',
        'Реквизиты выдаёт провайдер — не сразу и не всегда',
        'А пользователь видит не провайдера, а кассу',
      ],
    },
    {
      label: 'Исследование',
      question: 'Откуда знал, что чинить?',
      answers: [
        'Топ жалоб: деньги ушли, а баланс пуст',
        'И крипта, отправленная не в ту сеть',
        'Посмотрел воронку и кассы конкурентов',
        'С разработкой собрал ограничения провайдеров',
      ],
    },
    {
      label: 'Цель',
      question: 'Как поймём, что сработало?',
      answers: [
        'Цель — меньше сорванных депозитов и ручной сверки',
        'Платёж зачисляется сам — доля автозачислений',
        'Сбой не рвёт сессию — депозиты другим методом',
        'Раскатывали по брендам — сравнивали со старой',
      ],
    },
    {
      label: 'Решение 1 · Пополнение',
      question: 'Как платёж доходит без ручной сверки?',
      media: [
        {
          media: 'gallery',
          background: asset('case-product-cashier-bg.webp'),
          slides: [1, 2].map((i) => ({ src: asset(`case-product-deposit-${i}.webp`), alt: `Пополнение, слайд ${i}` })),
          ...cashierSize,
        },
      ],
      answers: [
        'Провайдер меняет сумму — я сделал это понятным',
        'По ней платёж зачисляется сам',
        'Для крипты — сеть и предупреждение у адреса',
      ],
    },
    {
      label: 'Решение 2 · Сбои',
      question: 'Что, если метод упал?',
      answers: [
        { strong: 'Реквизиты ищем до 90 секунд, не нашлись — повтор' },
        'Недоступный метод заменяется популярным',
        'Без фиата ведём в крипту',
      ],
    },
    {
      label: 'Решение 3 · Вывод',
      question: 'Что видно до кнопки вывода?',
      media: [
        {
          media: 'gallery',
          background: asset('case-product-cashier-bg.webp'),
          slides: [1, 2].map((i) => ({ src: asset(`case-product-withdraw-${i}.webp`), alt: `Вывод, слайд ${i}` })),
          ...cashierSize,
        },
      ],
      answers: ['Сумма к зачислению и бонусы, которые сгорят', 'Профиль не подтверждён — сразу ведём в профиль'],
    },
    {
      label: 'A/B-тест',
      question: 'Быстрый или стандартный вывод?',
      media: [{ media: 'image', src: asset('case-product-ab-v2.webp'), alt: 'Вывод: быстрый и стандартный', ...cashierSize }],
      answers: [
        'Хотели переложить часть комиссии на пользователя',
        'Тест вёл дизайнер команды под моим руководством',
        { strong: 'Быстрый', rest: ' — от 20 минут, с комиссией' },
        { strong: 'Стандартный', rest: ' — от 120 минут' },
        'Быстрый выбрало меньшинство — платить не готовы',
      ],
    },
    {
      label: 'Процесс',
      question: 'Как довёл до релиза?',
      answers: ['Каждая задача: Preview → Ready for dev', 'Около 900 экранов, 4 брейкпоинта, анимации в CodePen'],
    },
    {
      label: 'Результат',
      question: 'Что в итоге?',
      answers: [
        { strong: 'Конверсия +15%', rest: ' — оплату доводят до конца' },
        { strong: 'Обращений −20–40%', rest: ' — платежи доходят сами' },
        { strong: '8 валют', rest: ' — новый рынок без новой кассы' },
      ],
    },
  ],
};

const designSystem: CaseStudy = {
  id: '1win',
  cover: { src: asset('emoji-robot.webp'), alt: 'Робот' },
  title: 'Одна система для четырёх брендов',
  lead: 'Вместе с дизайн-лидом перестроил дизайн-систему White-Label продуктов: общий Foundation, брендовые библиотеки поверх него и процесс от задачи до Storybook.',
  meta: [
    { label: 'Роль', value: 'Ведущий дизайнер' },
    { label: 'Команда', value: '5 дизайнеров' },
    { label: 'Масштаб', value: '4 бренда, 16+ стран' },
    { label: 'Период', value: '2025 — сейчас' },
  ],
  sections: [
    {
      label: 'Моя роль',
      question: 'Что ты делал в проекте?',
      answers: ['С дизайн-лидом определил архитектуру библиотек', 'Выстроил DesignOps и вёл команду: ревью, ИПР'],
    },
    {
      label: 'Проблема',
      question: 'Что было не так?',
      answers: ['Один продукт, 4 бренда — компоненты разъехались', 'Базовый слой был скопирован в каждый бренд', 'Разработка получала разные макеты'],
    },
    {
      label: 'Цель',
      question: 'Зачем это бизнесу?',
      media: [
        {
          media: 'compare',
          before: asset('case-ds-libraries-1.webp'),
          after: asset('case-ds-libraries-2.webp'),
          alt: 'Продуктовые библиотеки двух брендов',
          ...systemSize,
        },
      ],
      answers: ['Новый бренд — без новой разработки', 'Команда не делает одну работу четыре раза'],
    },
    {
      label: 'Исследование',
      question: 'Что показал аудит?',
      answers: [
        'Прогнал библиотеку через свой AI-плагин',
        'Нашёл хардкод цветов и отвязанные инстансы',
        'Дубли компонентов по брендам, нехватка состояний',
        'Разделил, что меняется по бренду, а что общее',
      ],
    },
    {
      label: 'Решение 1 · Архитектура',
      question: 'Какие три слоя библиотек?',
      answers: ['Foundation → Core бренда → Product', 'Каждый слой берёт только из нижнего'],
    },
    {
      label: 'Решение 2 · Токены',
      question: 'Как бренд стал режимом переменных?',
      media: [
        {
          media: 'gallery',
          slides: ['Background', 'Content Button', 'Typography', 'Modal'].map((name, i) => ({
            src: asset(`case-ds-tokens-${i + 1}.webp`),
            alt: `Токены — ${name}`,
          })),
          ...systemSize,
        },
      ],
      answers: [
        '348 переменных в 7 коллекциях',
        'Режим бренда меняет цвет, шрифт и скругления',
        { strong: 'Цвет', rest: ' — Primitive → Semantic → Component' },
      ],
    },
    {
      label: 'Решение 3 · Связь с кодом',
      question: 'Когда компонент считается готовым?',
      answers: [
        'Сначала Figma уходила вперёд Storybook',
        'Теперь Ready for dev — только когда компонент в коде',
        'У готового две ссылки: Figma и Storybook',
      ],
    },
    {
      label: 'Процесс',
      question: 'Как задача доходит до разработки?',
      answers: [
        { strong: 'Creation Guide', rest: ' — Preview, Workspace, Ready for dev' },
        { strong: 'Всех сразу перевести не вышло — пошли по продукту' },
        { strong: 'Новый экран собираем рядом со старым' },
        'Уже переведены касса, главная и бонусы',
      ],
    },
    {
      label: 'Результат',
      question: 'Что в итоге?',
      media: [
        {
          media: 'brands',
          ...systemSize,
          initial: 1,
          groups: [
            { label: 'Code 1', home: '1-home', promo: '1-santa', title: 'Время Санты' },
            { label: 'Code 2', home: '2-1', promo: '2-2', title: 'Ducky Lucky' },
            { label: 'Code 3', home: '3-1', promo: '3-3', title: 'Турнир' },
          ].map(({ label, home, promo, title }) => ({
            label,
            slides: [
              { src: asset(`case-ds-code-${home}.webp`), alt: `${label} — Главная на компьютере и телефоне` },
              { src: asset(`case-ds-code-${promo}.webp`), alt: `${label} — ${title} на компьютере и телефоне` },
            ],
          })),
        },
      ],
      answers: [
        { strong: 'Бренд за 1–2 недели', rest: ' — рынок открываем быстрее' },
        { strong: 'Launch Kit', rest: ' — продукт стартует не с нуля' },
        { strong: 'Макеты вдвое быстрее', rest: ' — и меньше правок на ревью' },
      ],
    },
  ],
};

export const cases: CaseStudy[] = [designSystem, cashier];
export const findCase = (id: string | null) => cases.find((c) => c.id === id) ?? null;
