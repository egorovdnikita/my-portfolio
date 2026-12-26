import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './components/Cards';
import { calendar, contributionLabel, dayLabel } from './contrib';
import { icons, jobs, links, previews, profile, tools, type Preview } from './content';
import { useTheme } from './theme';
import { useMessageWidth } from './useMessageWidth';

const CASE_CLOSE_MS = 200;
const caseIds = new Set([previews.cashier.open.caseId, previews.ds.open.caseId]);

// Vite при повторном import пропускает уже запрошенный CSS, даже если тот не загрузился.
// Разделяем одну попытку между предзагрузкой и переходом до обновления страницы.
let caseRequest: Promise<typeof import('./components/CasePage')> | undefined;
const loadCase = () => (caseRequest ??= import('./components/CasePage'));

// Кейс открывается по адресу #/case/<id>: ссылку можно скопировать и отправить
const caseFromHash = () => {
  const m = window.location.hash.match(/^#\/case\/([\w-]+)/);
  return m && caseIds.has(m[1]) ? m[1] : null;
};

/** Сегодняшняя дата; обновляется в полночь и при возврате на вкладку, чтобы подписи дней не устаревали. */
function useToday(initialDay: string) {
  const [today, setToday] = useState(() => new Date(initialDay + 'T00:00:00'));
  useEffect(() => {
    const sync = () => setToday((prev) => (prev.toDateString() === new Date().toDateString() ? prev : new Date()));
    sync();
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
    const timer = window.setTimeout(sync, midnight + 1000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [today]);
  return today;
}

const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });
const dayMonth = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });

/** Подпись дня: «Сегодня», «Вчера», дальше «Пт, 20 нояб.» — отсчёт от сегодняшнего дня. */
function dayTitle(daysAgo: number, today: Date) {
  if (daysAgo === 0) return 'Сегодня';
  if (daysAgo === 1) return 'Вчера';
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
  const wd = weekday.format(d);
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${dayMonth.format(d)}`;
}

const emojiAssets: Record<string, string> = { '🫡': 'salute', '🤖': 'robot', '🤝': 'handshake' };
function AnimatedEmoji({ emoji }: { emoji: string }) {
  return <img className="animated-emoji" src={`${import.meta.env.BASE_URL}assets/emoji-${emojiAssets[emoji]}-sm.webp`} alt={emoji} width={20} height={20} loading="lazy" decoding="async" />;
}

/** Реакция на сообщение: синий кружок с эмодзи и два «пузырька мысли», как в макете. */
function Reaction({ emoji, right = -23, top = -23 }: { emoji: string; right?: number; top?: number }) {
  // Появляется один раз, когда сообщение целиком видно между шапкой и кнопкой «Написать»
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el || shown) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: '-120px 0px -100px 0px', threshold: 1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);
  return (
    <span ref={ref} className={`reaction${shown ? ' is-shown' : ''}`} style={{ right, top }} aria-hidden>
      <span className="reaction-dot reaction-dot--m" />
      <span className="reaction-dot reaction-dot--s" />
      <span className="reaction-face">{shown && <AnimatedEmoji emoji={emoji} />}</span>
    </span>
  );
}

function Bubble({ children, reaction, className = '' }: { children: ReactNode; reaction?: ReactNode; className?: string }) {
  return (
    <div className={`bubble${reaction ? ' has-reaction' : ''} ${className}`}>
      {children}
      {reaction}
    </div>
  );
}

type FxKind = 'ripple' | 'swing' | 'flip';

/**
 * Живые слова, как у sasi.codes: каждая буква анимируется со своей задержкой (--i),
 * Три мягких эффекта по кругу; соседние фразы сверху вниз идут в порядке волна → покачивание → переворот, чтобы на одном экране не было двух одинаковых. Слова не разрываются переносом.
 */
function Fx({ kind, children }: { kind: FxKind; children: string }) {
  let i = 0;
  return (
    <span className={`fx fx--${kind}`} aria-label={children}>
      {children.split(' ').map((word, w) => (
        <span key={w}>
          {w > 0 && ' '}
          <span className="fx-word" data-word={word} aria-hidden>
            <span className="fx-letters">
              {[...word].map((ch) => {
                const n = i++;
                return (
                  <span key={n} className="fx-letter" style={{ '--i': n } as React.CSSProperties}>
                    {ch}
                  </span>
                );
              })}
            </span>
          </span>
        </span>
      ))}
    </span>
  );
}

/** День переписки: подпись даты и сообщения. Хвостик — у последнего сообщения дня (через CSS). */
function Day({ daysAgo, today, children }: { daysAgo: number; today: Date; children: ReactNode }) {
  return (
    <section className="day">
      <p className="day-title">{dayTitle(daysAgo, today)}</p>
      {children}
    </section>
  );
}

// React 18 передаёт этот HTML-атрибут в нижнем регистре.
const previewPriority = { fetchpriority: 'low' };

function PreviewCard({ item, onOpenCase, className = '' }: { item: Preview; onOpenCase: (id: string) => void; className?: string }) {
  const external = !('caseId' in item.open);
  const body = (
    <>
      {/* Грузятся сразу: на медленной сети ленивая загрузка показывала пустые карточки при прокрутке */}
      <img className="preview-back" src={item.back} alt="" draggable={false} decoding="async" {...previewPriority} />
      <span className="preview-card">
        <img className="preview-img" src={item.image} alt={item.title} draggable={false} decoding="async" {...previewPriority} />
        <span className="preview-label">
          {item.label}
          {external && <Icon src={icons.external} size={12} className="icon--white" />}
        </span>
      </span>
    </>
  );
  if ('caseId' in item.open) {
    const id = item.open.caseId;
    return (
      <a
        className={`preview ${className}`}
        href={`#/case/${id}`}
        onClick={(e) => {
          if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onOpenCase(id);
        }}
      >
        {body}
      </a>
    );
  }
  return (
    <a className={`preview ${className}`} href={item.open.url} target="_blank" rel="noreferrer">
      {body}
    </a>
  );
}

function Contributions() {
  // Подсказка над клеткой: число вкладов и дата
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(null);
  const onOver = (e: React.PointerEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
    if (!el) return setTip(null);
    const i = Number(el.dataset.i);
    if (calendar.cells[i].future) return setTip(null);
    setTip({ i, x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop });
  };
  const tipCell = tip && calendar.cells[tip.i];
  return (
    <div
      className="contrib"
      style={{ '--weeks': calendar.weeks } as React.CSSProperties}
      role="img"
      aria-label={`Вклады на GitHub за 6 месяцев: ${calendar.total}`}
    >
      <div className="contrib-months" aria-hidden>
        {calendar.months.map((m) => (
          <span key={`${m.label}-${m.col}`} style={{ gridColumn: m.col }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="contrib-grid" aria-hidden onPointerOver={onOver} onPointerLeave={() => setTip(null)}>
        {calendar.cells.map((c, i) => (
          <span
            key={i}
            data-i={i}
            className={`contrib-cell${c.future ? ' is-future' : ''}${tip?.i === i ? ' is-hover' : ''}`}
            data-level={c.level}
            style={{ '--col': c.week } as React.CSSProperties}
          />
        ))}
      </div>
      {tipCell && (
        <span className="contrib-tip" style={{ left: tip.x, top: tip.y }} aria-hidden>
          {contributionLabel(tipCell.count)} · {dayLabel(tipCell.date)}
        </span>
      )}
    </div>
  );
}

/** Ссылка с логотипом перед ней; логотип и слово не разрываются переносом. */
function InlineLink({ link, variant }: { link: { label: string; url: string; icon: string }; variant: 'basis' | 'lyceum' | 'wink' }) {
  return (
    <span className="inline-link">
      <span className={`inline-logo inline-logo--${variant}`} aria-hidden>
        <img src={link.icon} alt="" draggable={false} />
      </span>
      <a href={link.url} target="_blank" rel="noreferrer">
        {link.label}
      </a>
    </span>
  );
}

export default function App({ initialDay }: { initialDay: string }) {
  const today = useToday(initialDay);
  useTheme();
  const [caseId, setCaseId] = useState<string | null>(null);
  const [caseModule, setCaseModule] = useState<typeof import('./components/CasePage') | null>(null);
  const [caseLoadFailed, setCaseLoadFailed] = useState(false);
  const [caseClosing, setCaseClosing] = useState(false);
  const [pageScroll, setPageScroll] = useState(0);
  const closeTimer = useRef<number | undefined>(undefined);
  const study = caseModule?.findCase(caseId);
  const CasePage = caseModule?.CasePage;
  useMessageWidth(study?.id ?? null);

  const cancelClose = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
  }, []);

  // Адрес и кнопка «Назад» в браузере управляют открытым кейсом
  useEffect(() => {
    const sync = () => {
      cancelClose();
      const id = caseFromHash();
      if (id) setPageScroll(window.scrollY);
      setCaseClosing(false);
      setCaseId(id);
    };
    sync();
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      cancelClose();
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, [cancelClose]);

  useEffect(() => {
    if (!caseId || caseModule) return;
    let active = true;
    setCaseLoadFailed(false);
    loadCase().then(
      (module) => { if (active) setCaseModule(module); },
      () => { if (active) setCaseLoadFailed(true); },
    );
    return () => { active = false; };
  }, [caseId, caseModule]);

  // Код кейса подгружается заранее, когда главная уже загрузилась и браузер свободен: кейс открывается без задержки
  useEffect(() => {
    if (caseModule) return;
    let active = true;
    let idle: number | undefined;
    const prefetch = () => {
      const run = () => loadCase().then((module) => { if (active) setCaseModule(module); }, () => {});
      idle = typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(run, { timeout: 3000 }) : setTimeout(run, 1500);
    };
    if (document.readyState === 'complete') prefetch();
    else window.addEventListener('load', prefetch, { once: true });
    return () => {
      active = false;
      window.removeEventListener('load', prefetch);
      if (idle === undefined) return;
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
  }, [caseModule]);

  const openCase = useCallback((id: string) => {
    cancelClose();
    setPageScroll(window.scrollY);
    setCaseClosing(false);
    if (caseFromHash() !== id) window.history.pushState(null, '', `#/case/${id}`);
    setCaseId(id);
  }, [cancelClose]);

  const closeCase = useCallback(() => {
    if (closeTimer.current !== undefined) return;
    setCaseClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = undefined;
      window.history.pushState(null, '', window.location.pathname + window.location.search);
      setCaseId(null);
      setCaseClosing(false);
    }, CASE_CLOSE_MS);
  }, []);

  useEffect(() => {
    if (!caseId) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeCase();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [caseId, closeCase]);

  const caseOpen = Boolean(study) && !caseClosing;
  // Под открытым кейсом страница не прокручивается
  useEffect(() => {
    document.documentElement.classList.toggle('is-locked', Boolean(study));
  }, [study]);

  return (
    <div className={`chat-app${caseOpen ? ' has-case' : ''}${study ? ' sheet-active' : ''}`} style={{ ['--page-scroll' as string]: `${pageScroll}px` }}>
      <div className="chat-surface">
      <header className="chat-head">
        <a className="contact" href={profile.telegramUrl} target="_blank" rel="noreferrer" aria-label="Написать в Telegram">
          <span className="contact-photo">
            <img src={`${import.meta.env.BASE_URL}assets/avatar-portrait.webp`} alt="Никита Егоров" width={64} height={64} draggable={false} />
          </span>
          <span className="contact-pill">
            {profile.name}
            <Icon src={icons.chevronRight} className="icon--subtle" />
          </span>
        </a>
      </header>

      <main className="chat">
        <Day daysAgo={6} today={today}>
          <Bubble>Привет! Я Никита, продуктовый дизайнер 👋</Bubble>
          <Bubble>Рад, что заглянули</Bubble>
          <Bubble>Расскажу о себе коротко, как в чате</Bubble>
          <Bubble>
            <Fx kind="ripple">Давайте начнём</Fx> 👇
          </Bubble>
        </Day>

        <Day daysAgo={5} today={today}>
          <Bubble>Немного об опыте</Bubble>
          {jobs.map((job) => (
            <Bubble key={job.company} className="bubble--job">
              <img className="job-logo" src={job.logo} alt="" draggable={false} />
              <span className="job-name">{job.company}</span>
              <span className="job-period">{job.period}</span>
            </Bubble>
          ))}
          <Bubble reaction={<Reaction emoji="🫡" />}>Четыре года в продуктовом дизайне</Bubble>
          <Bubble>
            Сейчас — <Fx kind="swing">ведущий дизайнер</Fx>
          </Bubble>
        </Day>

        <Day daysAgo={4} today={today}>
          <Bubble>
            По вечерам собираю <Fx kind="flip">приложения с AI</Fx>
          </Bubble>
          {/* Календарь и инструменты — одно сообщение с обводкой */}
          <Bubble className="bubble--contrib">
            <Contributions />
            <span className="tools">
              {tools.map((tool) => (
                <span key={tool.name} className="tool">
                  <img className="tool-logo" src={tool.icon} alt="" draggable={false} />
                  {tool.name}
                </span>
              ))}
            </span>
          </Bubble>
          <Bubble className="bubble--icon">
            <span>
              Выкладываю их на{' '}
              <a href={links.github.url} target="_blank" rel="noreferrer">
                {links.github.label}
              </a>
            </span>
            <img src={links.github.icon} alt="" width={18} height={18} draggable={false} />
          </Bubble>
          <Bubble reaction={<Reaction emoji="🤖" right={-19} top={-22.95} />}>А ещё люблю участвовать в хакатонах</Bubble>
          <Bubble>Кстати</Bubble>
          <Bubble className="bubble--icon">
            <span>
              Выигрывал дизайн-конкурс{' '}
              <a href={links.workspace.url} target="_blank" rel="noreferrer">
                {links.workspace.label}
              </a>
            </span>
            <img src={links.workspace.icon} alt="" width={18} height={18} draggable={false} />
          </Bubble>
        </Day>

        <Day daysAgo={3} today={today}>
          <Bubble>Давайте покажу, что делаю сейчас 👇</Bubble>
          <PreviewCard item={previews.cashier} onOpenCase={openCase} className="preview--case" />
          <Bubble>Это касса: пополнение и вывод</Bubble>
          <Bubble>
            Один путь для <Fx kind="ripple">фиата и крипты</Fx>
          </Bubble>
          <Bubble>Но риски видны до отправки денег</Bubble>
        </Day>

        <Day daysAgo={2} today={today}>
          <PreviewCard item={previews.ds} onOpenCase={openCase} className="preview--case" />
          <Bubble>А это дизайн-система для 4 брендов</Bubble>
          <Bubble>
            Решал, <Fx kind="swing">где общее, а где своё</Fx>
          </Bubble>
        </Day>

        <Day daysAgo={1} today={today}>
          <Bubble>До этого был Ростелеком</Bubble>
          <Bubble className="bubble--links">
            <span>Делал сайт</span>
            <InlineLink link={links.basis} variant="basis" />
            <span>и платформу</span>
            <InlineLink link={links.lyceum} variant="lyceum" />
          </Bubble>
          <Bubble>
            Оба кейса — на <Fx kind="flip">Behance</Fx>
          </Bubble>
          <Bubble className="bubble--links">
            <span>И стриминговый сервис</span>
            <InlineLink link={links.wink} variant="wink" />
          </Bubble>
        </Day>

        <Day daysAgo={0} today={today}>
          <Bubble>Буду рад познакомиться</Bubble>
          <Bubble reaction={<Reaction emoji="🤝" top={-23.49} />}>
            Расскажете о своей <Fx kind="swing">команде</Fx>?
          </Bubble>
        </Day>
      </main>

      <div className="compose">
        <a className="compose-btn" href={profile.telegramUrl} target="_blank" rel="noreferrer">
          Написать
          <img src={icons.send} alt="" width={20} height={20} draggable={false} />
        </a>
      </div>

      </div>
      {study && CasePage && <CasePage study={study} closing={caseClosing} onClose={closeCase} />}
      {/* Пока код кейса догружается, ничего не показываем; сообщение — только если загрузка сорвалась */}
      {caseId && !caseModule && caseLoadFailed && (
        <div className="case-load-status" role="status">
          Кейс не загрузился. <button type="button" onClick={() => window.location.reload()}>Обновить страницу</button>
        </div>
      )}
    </div>
  );
}
