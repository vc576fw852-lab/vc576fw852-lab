import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  api,
  absoluteUrl,
  type CapsuleDTO,
  type CountdownDTO,
  type CountdownIcon as CountdownIconKind,
  type DashboardDTO,
  type EventDTO,
  type InviteInfo,
  type Palette,
  type PairDTO,
  type Recurrence,
  type ThemeName,
  type Appearance,
  type WishDTO,
} from "./api";
import {
  getActivePair,
  listPairs,
  removePair,
  savePair,
  setActivePair,
} from "./storage";
import { useCounter } from "./useCounter";
import { RollingNumber } from "./RollingDigit";
import {
  daysBetween,
  formatDateLong,
  formatDayLong,
  isoToLocalInput,
  localInputToIso,
  pad2,
  parseIsoDate,
  todayIsoDate,
} from "./format";
import {
  BellIcon,
  CalendarIcon,
  CameraIcon,
  CheckIcon,
  ChevronLeft,
  ChevronRight,
  CopyIcon,
  CountdownIconByName,
  countdownIconNames,
  HeartIcon,
  HeartSymbolLarge,
  HomeIcon,
  HourglassIcon,
  ListIcon,
  LockIcon,
  MessageIcon,
  PaletteIcon,
  PencilIcon,
  PersonIcon,
  PlusIcon,
  ShareIcon,
  TrashIcon,
  UnlockIcon,
} from "./icons";

// ============================================================================
// Routing (hash-based)
// ============================================================================

type Route = { kind: "home" } | { kind: "invite"; token: string } | { kind: "new" };

function parseHash(hash: string): Route {
  const stripped = hash.replace(/^#/, "").replace(/^\//, "");
  if (!stripped) return { kind: "home" };
  const parts = stripped.split("/").filter(Boolean);
  if (parts[0] === "invite" && parts[1]) {
    return { kind: "invite", token: decodeURIComponent(parts[1]) };
  }
  if (parts[0] === "new") return { kind: "new" };
  return { kind: "home" };
}

function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

function navigate(route: Route) {
  const hash =
    route.kind === "home"
      ? ""
      : route.kind === "new"
        ? "#/new"
        : `#/invite/${encodeURIComponent(route.token)}`;
  if (window.location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = hash;
  }
}

// ============================================================================
// Toast
// ============================================================================

function useToast() {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const show = useCallback((msg: string) => {
    setToast(msg);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  return { toast, show };
}

// ============================================================================
// Modal
// ============================================================================

function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal glass" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

// ============================================================================
// Background orbs (parallax with mouse)
// ============================================================================

function ParallaxOrbs() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onMove = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth - 0.5) * 14;
      const y = (e.clientY / window.innerHeight - 0.5) * 14;
      el.style.setProperty("--mx", `${x}px`);
      el.style.setProperty("--my", `${y}px`);
      const orbs = el.querySelectorAll<HTMLElement>(".bg-orb");
      orbs.forEach((o, i) => {
        const k = (i + 1) * 8;
        o.style.transform = `translate(calc(-50% + ${x * (k / 4)}px), calc(-50% + ${y * (k / 4)}px))`;
      });
    };
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, []);
  return (
    <>
      <div className="bg-orbs" ref={ref}>
        <div className="bg-orb bg-orb--1" />
        <div className="bg-orb bg-orb--2" />
        <div className="bg-orb bg-orb--3" />
      </div>
      <div className="bg-grain" />
    </>
  );
}

// ============================================================================
// Avatar
// ============================================================================

function Avatar({
  self, name, photoUrl, onPickPhoto, onEditName, onRemovePhoto,
}: {
  self: boolean;
  name: string | null;
  photoUrl: string | null;
  onPickPhoto: () => void;
  onEditName: () => void;
  onRemovePhoto?: () => void;
}) {
  const url = absoluteUrl(photoUrl);
  const initials = useMemo(() => {
    if (!name) return null;
    const parts = name.trim().split(/\s+/);
    return parts.slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join("");
  }, [name]);
  const bgStyle = url ? { backgroundImage: `url(${url})` } : undefined;
  const displayName = name?.trim() || (self ? "Это я" : "Партнёр");

  return (
    <div className="avatar">
      <button
        type="button"
        className={`avatar-button ${self ? "avatar-button--self" : ""}`}
        onClick={self ? onPickPhoto : undefined}
        disabled={!self}
        title={self ? "Загрузить фото" : undefined}
      >
        <div className="avatar-inner" style={bgStyle}>
          {!url && (initials ? <span>{initials}</span> : <PersonIcon className="avatar-placeholder-icon" />)}
        </div>
        {self && (
          <span className="avatar-edit-badge" aria-hidden>
            <CameraIcon />
          </span>
        )}
      </button>
      <button
        type="button"
        className={`avatar-name-button ${self ? "avatar-name-button--self" : ""}`}
        onClick={self ? onEditName : undefined}
        disabled={!self}
        title={self ? "Изменить имя" : undefined}
      >
        {displayName}
        {self && <PencilIcon style={{ width: 12, height: 12, opacity: 0.6 }} />}
      </button>
      {self && url && onRemovePhoto && (
        <button type="button" className="btn btn--ghost btn--compact" onClick={onRemovePhoto} style={{ marginTop: -2 }}>
          <TrashIcon style={{ width: 14, height: 14 }} /> Убрать фото
        </button>
      )}
    </div>
  );
}

// ============================================================================
// Counter (rolling digits)
// ============================================================================

function CounterCard({ startIso, onPickDate }: { startIso: string | null; onPickDate: () => void }) {
  const parts = useCounter(startIso);

  if (!startIso || !parts) {
    return (
      <section className="glass counter-card">
        <div className="counter-eyebrow">Вместе</div>
        <div className="counter-headline">Выберите дату</div>
        <button type="button" className="btn btn--primary" onClick={onPickDate}>
          <CalendarIcon style={{ width: 16, height: 16 }} /> Установить дату
        </button>
      </section>
    );
  }

  const cells: { v: number; label: string; pad?: number }[] = [
    { v: parts.years, label: "лет" },
    { v: parts.months, label: "мес" },
    { v: parts.days, label: "дн" },
    { v: parts.hours, label: "ч", pad: 2 },
    { v: parts.minutes, label: "мин", pad: 2 },
    { v: parts.seconds, label: "сек", pad: 2 },
  ];

  return (
    <section className="glass counter-card">
      <div className="counter-eyebrow">{parts.future ? "Осталось до даты" : "Вместе"}</div>
      <div className="counter-headline">{formatDateLong(startIso)}</div>
      <div className="counter-grid">
        {cells.map((c, i) => (
          <div className="cell" key={i}>
            <div className="cell-num"><RollingNumber value={c.v} minDigits={c.pad ?? 1} /></div>
            <div className="cell-label">{c.label}</div>
          </div>
        ))}
      </div>
      <div className="counter-foot">
        {parts.totalDays.toLocaleString("ru-RU")} {plural(parts.totalDays, ["день", "дня", "дней"])} в сумме
      </div>
    </section>
  );
}

function plural(n: number, forms: [string, string, string]) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

// ============================================================================
// Theme picker
// ============================================================================

const THEMES: { id: ThemeName; name: string; gradient: string }[] = [
  { id: "rose", name: "Rose", gradient: "linear-gradient(135deg, #ff5e8a, #ff9a7a, #f1c9ff)" },
  { id: "aurora", name: "Aurora", gradient: "linear-gradient(135deg, #5fd7ff, #7a8cff, #c69bff)" },
  { id: "sunset", name: "Sunset", gradient: "linear-gradient(135deg, #ff8060, #ffa552, #ff6f9c)" },
  { id: "ocean", name: "Ocean", gradient: "linear-gradient(135deg, #5fb0ff, #6fe3d2, #aac2ff)" },
  { id: "forest", name: "Forest", gradient: "linear-gradient(135deg, #67d6a9, #c8e095, #74d0d0)" },
];

function ThemePicker({
  open, onClose, current, appearance, onChange,
}: {
  open: boolean;
  onClose: () => void;
  current: ThemeName;
  appearance: Appearance;
  onChange: (patch: { theme?: ThemeName; appearance?: Appearance }) => void;
}) {
  return (
    <Modal open={open} onClose={onClose}>
      <h2>Оформление</h2>
      <p>Тема и палитра синхронизируются у обоих партнёров.</p>

      <div className="field">
        <span className="field-label">Палитра</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 8 }}>
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange({ theme: t.id })}
              style={{
                background: t.gradient,
                border: current === t.id ? "2px solid #fff" : "2px solid transparent",
                borderRadius: 14,
                aspectRatio: "1",
                cursor: "pointer",
                position: "relative",
              }}
              title={t.name}
            >
              {current === t.id && (
                <CheckIcon style={{ width: 18, height: 18, color: "#fff", position: "absolute", inset: 0, margin: "auto", filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.5))" }} />
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Режим</span>
        <div className="row">
          {(["dark", "light"] as Appearance[]).map((a) => (
            <button
              key={a}
              type="button"
              className={`btn ${appearance === a ? "btn--primary" : ""}`}
              onClick={() => onChange({ appearance: a })}
            >
              {a === "dark" ? "Тёмный" : "Светлый"}
            </button>
          ))}
        </div>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>Готово</button>
      </div>
    </Modal>
  );
}

// ============================================================================
// Pair card (avatars + heart + date chip)
// ============================================================================

function PairCard({
  pair,
  onPickPhoto, onRemovePhoto, onEditName,
  onPickDate,
}: {
  pair: PairDTO;
  onPickPhoto: () => void;
  onRemovePhoto: () => void;
  onEditName: () => void;
  onPickDate: () => void;
}) {
  const me = pair.members.find((m) => m.slot === pair.me_slot) ?? null;
  const other = pair.members.find((m) => m.slot !== pair.me_slot) ?? null;
  return (
    <section className="glass pair-card">
      <div className="pair-row">
        <Avatar
          self
          name={me?.name ?? null}
          photoUrl={me?.photo_url ?? null}
          onPickPhoto={onPickPhoto}
          onEditName={onEditName}
          onRemovePhoto={me?.photo_url ? onRemovePhoto : undefined}
        />
        <HeartSymbolLarge className="pair-heart" />
        <Avatar
          self={false}
          name={other?.name ?? null}
          photoUrl={other?.photo_url ?? null}
          onPickPhoto={() => {}}
          onEditName={() => {}}
        />
      </div>
      <button type="button" className="date-chip" onClick={onPickDate}>
        <CalendarIcon /> {formatDateLong(pair.start_date)}
      </button>
    </section>
  );
}

// ============================================================================
// Date / name modals
// ============================================================================

function DateModal({
  open, current, onClose, onSubmit,
}: {
  open: boolean; current: string | null;
  onClose: () => void; onSubmit: (iso: string | null) => Promise<void> | void;
}) {
  const [val, setVal] = useState(() => isoToLocalInput(current));
  useEffect(() => { setVal(isoToLocalInput(current)); }, [current, open]);
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose}>
      <h2>Когда у вас всё началось?</h2>
      <p>Дата и время старта отношений. Любой партнёр может изменить её.</p>
      <div className="field">
        <span className="field-label">Дата и время</span>
        <input className="input" type="datetime-local" value={val} onChange={(e) => setVal(e.target.value)} />
      </div>
      <div className="modal-actions">
        {current && (
          <button type="button" className="btn btn--danger btn--compact" disabled={busy}
            onClick={async () => { setBusy(true); try { await onSubmit(null); } finally { setBusy(false); } }}>
            Удалить дату
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>Отмена</button>
        <button type="button" className="btn btn--primary" disabled={busy || !val}
          onClick={async () => {
            setBusy(true);
            try { await onSubmit(localInputToIso(val)); onClose(); } finally { setBusy(false); }
          }}>
          Сохранить
        </button>
      </div>
    </Modal>
  );
}

function NameModal({
  open, current, onClose, onSubmit,
}: {
  open: boolean; current: string | null;
  onClose: () => void; onSubmit: (name: string | null) => Promise<void> | void;
}) {
  const [val, setVal] = useState(current ?? "");
  useEffect(() => { setVal(current ?? ""); }, [current, open]);
  return (
    <Modal open={open} onClose={onClose}>
      <h2>Как тебя зовут?</h2>
      <p>Имя видит только твой партнёр.</p>
      <input className="input" placeholder="Имя" value={val} onChange={(e) => setVal(e.target.value)} maxLength={80} autoFocus />
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>Отмена</button>
        <button type="button" className="btn btn--primary"
          onClick={async () => { await onSubmit(val.trim() || null); onClose(); }}>
          Сохранить
        </button>
      </div>
    </Modal>
  );
}

// ============================================================================
// Invite share strip
// ============================================================================

function InviteStrip({ inviteUrl, onCopy }: { inviteUrl: string; onCopy: () => void }) {
  const tg = `https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent("Будем вместе считать дни")}`;
  const wa = `https://wa.me/?text=${encodeURIComponent("Будем вместе считать дни  " + inviteUrl)}`;
  const mail = `mailto:?subject=${encodeURIComponent("Love Counter")}&body=${encodeURIComponent(inviteUrl)}`;
  return (
    <section className="glass invite-card">
      <h3>Пригласите партнёра</h3>
      <p>Партнёр станет вторым участником пары, и вы будете видеть один и тот же счётчик и события.</p>
      <div className="invite-row">
        <input value={inviteUrl} readOnly onFocus={(e) => e.currentTarget.select()} />
        <button className="btn btn--compact" onClick={onCopy}><CopyIcon style={{ width: 14, height: 14 }} /> Скопировать</button>
      </div>
      <div className="share-row">
        <a className="btn btn--compact" href={tg} target="_blank" rel="noreferrer"><ShareIcon style={{ width: 14, height: 14 }} /> Telegram</a>
        <a className="btn btn--compact" href={wa} target="_blank" rel="noreferrer"><ShareIcon style={{ width: 14, height: 14 }} /> WhatsApp</a>
        <a className="btn btn--compact" href={mail}><MessageIcon style={{ width: 14, height: 14 }} /> Почта</a>
      </div>
    </section>
  );
}

// ============================================================================
// Calendar (events tab)
// ============================================================================

const COLOR_OPTIONS: Palette[] = ["rose", "violet", "peach", "mint", "sky", "amber"];
const RECURRENCE_OPTIONS: { v: Recurrence; label: string }[] = [
  { v: "none", label: "Один раз" },
  { v: "yearly", label: "Каждый год" },
  { v: "monthly", label: "Каждый месяц" },
];

function CalendarMonth({
  ymd,
  events,
  onPrev, onNext,
  onPickDate,
}: {
  ymd: { y: number; m: number };
  events: EventDTO[];
  onPrev: () => void;
  onNext: () => void;
  onPickDate: (date: string) => void;
}) {
  const { y, m } = ymd; // m 1-12
  const first = new Date(y, m - 1, 1);
  const start = new Date(first);
  // start grid on Monday
  const dayOfWeek = (first.getDay() + 6) % 7; // 0=Mon...6=Sun
  start.setDate(first.getDate() - dayOfWeek);

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;

  const eventsByKey = useMemo(() => {
    const map = new Map<string, EventDTO[]>();
    for (const e of events) {
      const eDate = parseIsoDate(e.on_date);
      // If recurrence yearly: render in this view if month matches
      // monthly: render every month, on the same day
      // none: only the original date
      if (e.recurrence === "yearly") {
        if (eDate.getMonth() + 1 === m) {
          const key = `${y}-${pad2(m)}-${pad2(eDate.getDate())}`;
          (map.get(key) ?? map.set(key, []).get(key)!).push(e);
        }
      } else if (e.recurrence === "monthly") {
        const day = eDate.getDate();
        const last = new Date(y, m, 0).getDate();
        if (day <= last) {
          const key = `${y}-${pad2(m)}-${pad2(day)}`;
          (map.get(key) ?? map.set(key, []).get(key)!).push(e);
        }
      } else {
        const key = e.on_date.slice(0, 10);
        (map.get(key) ?? map.set(key, []).get(key)!).push(e);
      }
    }
    return map;
  }, [events, y, m]);

  const cells: { date: Date; key: string; other: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    cells.push({ date: d, key, other: d.getMonth() + 1 !== m });
  }

  const monthName = new Date(y, m - 1, 1).toLocaleDateString("ru-RU", { month: "long", year: "numeric" });

  return (
    <div>
      <div className="cal-head">
        <button type="button" className="btn btn--icon" onClick={onPrev}><ChevronLeft /></button>
        <div className="cal-title">{monthName.charAt(0).toUpperCase() + monthName.slice(1)}</div>
        <button type="button" className="btn btn--icon" onClick={onNext}><ChevronRight /></button>
      </div>
      <div className="cal-grid">
        {["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "ВС"].map((d) => (
          <div key={d} className="cal-dow">{d}</div>
        ))}
        {cells.map(({ date, key, other }) => {
          const evs = eventsByKey.get(key);
          return (
            <button
              type="button"
              key={key}
              className="cal-cell"
              data-other={other ? "true" : "false"}
              data-today={key === todayKey ? "true" : "false"}
              data-has-event={evs ? "true" : "false"}
              onClick={() => onPickDate(key)}
            >
              <span>{date.getDate()}</span>
              {evs && (
                <div className="cal-dot-row">
                  {evs.slice(0, 3).map((e) => <span className="cal-dot" key={e.id} data-c={e.color} />)}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EventModal({
  open, initial, defaultDate, onClose, onSubmit, onDelete,
}: {
  open: boolean;
  initial: EventDTO | null;
  defaultDate: string | null;
  onClose: () => void;
  onSubmit: (body: Omit<EventDTO, "id" | "created_at" | "created_by_slot">) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayIsoDate());
  const [recurrence, setRecurrence] = useState<Recurrence>("yearly");
  const [color, setColor] = useState<Palette>("rose");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(initial?.title ?? "");
      setDate(initial?.on_date.slice(0, 10) ?? defaultDate ?? todayIsoDate());
      setRecurrence((initial?.recurrence as Recurrence) ?? "yearly");
      setColor((initial?.color as Palette) ?? "rose");
      setNote(initial?.note ?? "");
    }
  }, [open, initial, defaultDate]);

  return (
    <Modal open={open} onClose={onClose}>
      <h2>{initial ? "Событие" : "Новое событие"}</h2>
      <div className="field"><span className="field-label">Название</span>
        <input className="input" placeholder="День святого Валентина" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus />
      </div>
      <div className="field"><span className="field-label">Дата</span>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div className="field"><span className="field-label">Повторение</span>
        <select className="input" value={recurrence} onChange={(e) => setRecurrence(e.target.value as Recurrence)}>
          {RECURRENCE_OPTIONS.map((r) => <option key={r.v} value={r.v}>{r.label}</option>)}
        </select>
      </div>
      <div className="field"><span className="field-label">Цвет</span>
        <div className="color-row">
          {COLOR_OPTIONS.map((c) => (
            <button key={c} type="button" className="color-pill" data-c={c} data-active={color === c} onClick={() => setColor(c)} aria-label={c} />
          ))}
        </div>
      </div>
      <div className="field"><span className="field-label">Заметка</span>
        <textarea className="input" placeholder="Можно описать или оставить пустым" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </div>

      <div className="modal-actions">
        {onDelete && initial && (
          <button type="button" className="btn btn--danger btn--compact" disabled={busy}
            onClick={async () => { setBusy(true); try { await onDelete(); onClose(); } finally { setBusy(false); } }}>
            Удалить
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>Отмена</button>
        <button type="button" className="btn btn--primary" disabled={!title.trim() || !date || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSubmit({ title: title.trim(), on_date: date, recurrence, color, note: note.trim() || null });
              onClose();
            } finally { setBusy(false); }
          }}>
          Сохранить
        </button>
      </div>
    </Modal>
  );
}

function EventsListBlock({ events, title, onEdit }: { events: EventDTO[]; title: string; onEdit: (e: EventDTO) => void }) {
  if (!events.length) return null;
  return (
    <div style={{ marginTop: 6 }}>
      <div className="section-sub" style={{ margin: "12px 4px 6px" }}>{title}</div>
      <div className="glass--inset" style={{ padding: "4px 12px" }}>
        {events.map((e) => {
          const next = nextOccurrence(e);
          return (
            <button key={e.id} type="button" className="event-row" style={{ width: "100%", background: "transparent", border: 0, color: "inherit", textAlign: "left", cursor: "pointer" }} onClick={() => onEdit(e)}>
              <span className="event-pill" data-c={e.color} />
              <span className="event-meta">
                <div className="event-title">{e.title}</div>
                <div className="event-meta-sub">
                  {formatDayLong(next)} {e.recurrence !== "none" ? "· " + (e.recurrence === "yearly" ? "ежегодно" : "ежемесячно") : ""}
                  {next && Number.isFinite(daysBetween(todayIsoDate(), next)) ? ` · ${humanDayDiff(next)}` : ""}
                </div>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function nextOccurrence(e: EventDTO): string {
  const t = todayIsoDate();
  const today = parseIsoDate(t);
  const orig = parseIsoDate(e.on_date);
  if (e.recurrence === "none") return e.on_date;
  if (e.recurrence === "yearly") {
    let candidate = new Date(today.getFullYear(), orig.getMonth(), orig.getDate());
    if (candidate < today) candidate = new Date(today.getFullYear() + 1, orig.getMonth(), orig.getDate());
    return `${candidate.getFullYear()}-${pad2(candidate.getMonth() + 1)}-${pad2(candidate.getDate())}`;
  }
  // monthly
  let candidate = new Date(today.getFullYear(), today.getMonth(), orig.getDate());
  if (candidate < today) candidate = new Date(today.getFullYear(), today.getMonth() + 1, orig.getDate());
  return `${candidate.getFullYear()}-${pad2(candidate.getMonth() + 1)}-${pad2(candidate.getDate())}`;
}

function humanDayDiff(toIso: string): string {
  const n = daysBetween(todayIsoDate(), toIso);
  if (n === 0) return "сегодня";
  if (n === 1) return "завтра";
  if (n === -1) return "вчера";
  if (n > 0) return `через ${n} ${plural(n, ["день", "дня", "дней"])}`;
  return `${-n} ${plural(-n, ["день", "дня", "дней"])} назад`;
}

// ============================================================================
// Countdown widget
// ============================================================================

function CountdownCard({ cd, onEdit }: { cd: CountdownDTO; onEdit: () => void }) {
  const today = todayIsoDate();
  const totalDays = Math.max(1, daysBetween(cd.started_on, cd.target_on));
  const passedRaw = daysBetween(cd.started_on, today);
  const passed = Math.min(Math.max(passedRaw, 0), totalDays);
  const remaining = Math.max(0, totalDays - passed);
  const percent = Math.round((passed / totalDays) * 100);
  // Strip: show last 28 of progress relative to total. If <=28 days, show all.
  const stripCount = Math.min(28, totalDays);
  const stripStart = totalDays - stripCount; // index where the strip begins
  return (
    <button type="button" className="countdown-card" data-c={cd.color} onClick={onEdit} style={{ width: "100%", textAlign: "left", marginTop: 10, cursor: "pointer" }}>
      <div className="countdown-head">
        <span className="countdown-icon"><CountdownIconByName name={cd.icon as CountdownIconKind} /></span>
        <div className="countdown-title">{cd.title}</div>
      </div>
      <div className="countdown-big">
        <span className="countdown-num">{remaining.toLocaleString("ru-RU")}</span>
        <span className="countdown-unit">{plural(remaining, ["день остался", "дня осталось", "дней осталось"])}</span>
      </div>
      <div className="countdown-strip">
        {Array.from({ length: stripCount }).map((_, i) => {
          const dayIndex = stripStart + i + 1; // 1..total
          const isPassed = dayIndex <= passed;
          const isToday = dayIndex === passed + 1 && remaining > 0;
          return <div key={i} className="day" data-passed={isPassed ? "true" : "false"} data-today={isToday ? "true" : "false"} />;
        })}
      </div>
      <div className="countdown-progressbar"><span style={{ width: `${percent}%` }} /></div>
      <div className="countdown-foot">
        <span>{formatDayLong(cd.started_on)} → {formatDayLong(cd.target_on)}</span>
        <span>{percent}%</span>
      </div>
    </button>
  );
}

function CountdownModal({
  open, initial, onClose, onSubmit, onDelete,
}: {
  open: boolean;
  initial: CountdownDTO | null;
  onClose: () => void;
  onSubmit: (body: Omit<CountdownDTO, "id" | "created_at" | "created_by_slot">) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [started, setStarted] = useState(todayIsoDate());
  const [target, setTarget] = useState(todayIsoDate());
  const [color, setColor] = useState<Palette>("rose");
  const [icon, setIcon] = useState<CountdownIconKind>("hourglass");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(initial?.title ?? "");
      setStarted(initial?.started_on.slice(0, 10) ?? todayIsoDate());
      setTarget(initial?.target_on.slice(0, 10) ?? todayIsoDate());
      setColor((initial?.color as Palette) ?? "rose");
      setIcon((initial?.icon as CountdownIconKind) ?? "hourglass");
      setNote(initial?.note ?? "");
    }
  }, [open, initial]);

  return (
    <Modal open={open} onClose={onClose}>
      <h2>{initial ? "Счётчик" : "Новый счётчик"}</h2>
      <p>Например: «До дембеля Серёжи» или «До отпуска».</p>
      <div className="field"><span className="field-label">Название</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus />
      </div>
      <div className="row">
        <div className="field"><span className="field-label">Старт</span>
          <input className="input" type="date" value={started} onChange={(e) => setStarted(e.target.value)} />
        </div>
        <div className="field"><span className="field-label">Цель</span>
          <input className="input" type="date" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
      </div>
      <div className="field"><span className="field-label">Иконка</span>
        <div className="icon-row">
          {countdownIconNames.map((n) => (
            <button key={n} type="button" className="icon-pill" data-active={icon === n} onClick={() => setIcon(n as CountdownIconKind)} aria-label={n}>
              <CountdownIconByName name={n} />
            </button>
          ))}
        </div>
      </div>
      <div className="field"><span className="field-label">Цвет</span>
        <div className="color-row">
          {COLOR_OPTIONS.map((c) => (
            <button key={c} type="button" className="color-pill" data-c={c} data-active={color === c} onClick={() => setColor(c)} aria-label={c} />
          ))}
        </div>
      </div>
      <div className="field"><span className="field-label">Заметка</span>
        <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </div>
      <div className="modal-actions">
        {onDelete && initial && (
          <button type="button" className="btn btn--danger btn--compact" disabled={busy}
            onClick={async () => { setBusy(true); try { await onDelete(); onClose(); } finally { setBusy(false); } }}>
            Удалить
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>Отмена</button>
        <button type="button" className="btn btn--primary" disabled={!title.trim() || !started || !target || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSubmit({ title: title.trim(), started_on: started, target_on: target, color, icon, note: note.trim() || null });
              onClose();
            } finally { setBusy(false); }
          }}>
          Сохранить
        </button>
      </div>
    </Modal>
  );
}

// ============================================================================
// Wishes
// ============================================================================

function WishlistView({
  wishes, onAdd, onToggle, onDelete,
}: {
  wishes: WishDTO[];
  onAdd: (title: string) => Promise<void>;
  onToggle: (w: WishDTO) => Promise<void>;
  onDelete: (w: WishDTO) => Promise<void>;
}) {
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="glass section">
      <div className="section-head">
        <h3 className="section-title">Желания и планы</h3>
        <span className="section-sub">{wishes.filter((w) => !w.done).length} активных</span>
      </div>

      {wishes.length === 0 && (
        <div className="empty"><strong>Пусто</strong>Запишите сюда идеи для свиданий, путешествий и общих целей.</div>
      )}

      {wishes.map((w) => (
        <div key={w.id} className={`wish-row ${w.done ? "done" : ""}`}>
          <button type="button" className="checkbox" data-checked={w.done} onClick={() => onToggle(w)} aria-label="Отметить выполненным">
            <CheckIcon />
          </button>
          <div className="wish-title">{w.title}</div>
          <button type="button" className="btn btn--icon btn--ghost" onClick={() => onDelete(w)} title="Удалить">
            <TrashIcon style={{ width: 14, height: 14 }} />
          </button>
        </div>
      ))}

      <div className="add-row">
        <input className="input" placeholder="Поход в кино, поездка к морю..." value={val} onChange={(e) => setVal(e.target.value)} maxLength={180}
          onKeyDown={async (e) => {
            if (e.key === "Enter" && val.trim() && !busy) {
              setBusy(true); try { await onAdd(val.trim()); setVal(""); } finally { setBusy(false); }
            }
          }} />
        <button type="button" className="btn btn--primary" disabled={!val.trim() || busy}
          onClick={async () => { setBusy(true); try { await onAdd(val.trim()); setVal(""); } finally { setBusy(false); } }}>
          <PlusIcon style={{ width: 14, height: 14 }} /> Добавить
        </button>
      </div>
    </section>
  );
}

// ============================================================================
// Capsules
// ============================================================================

function CapsuleModal({
  open, onClose, onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (body: { title: string | null; body: string; unlock_on: string }) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState(todayIsoDate());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setTitle(""); setBody("");
      const t = new Date();
      t.setDate(t.getDate() + 30);
      setDate(`${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`);
    }
  }, [open]);
  return (
    <Modal open={open} onClose={onClose}>
      <h2>Новая капсула</h2>
      <p>Сообщение откроется в указанную дату — у обоих партнёров.</p>
      <div className="field"><span className="field-label">Заголовок (опционально)</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      </div>
      <div className="field"><span className="field-label">Сообщение</span>
        <textarea className="input" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} autoFocus />
      </div>
      <div className="field"><span className="field-label">Открыть в день</span>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>Отмена</button>
        <button type="button" className="btn btn--primary" disabled={!body.trim() || !date || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSubmit({ title: title.trim() || null, body: body.trim(), unlock_on: date });
              onClose();
            } finally { setBusy(false); }
          }}>
          Запечатать
        </button>
      </div>
    </Modal>
  );
}

function CapsuleCard({ c, mySlot, onOpen, onDelete }: { c: CapsuleDTO; mySlot: 1 | 2; onOpen: () => void; onDelete: () => void }) {
  const isMine = c.author_slot === mySlot;
  const diff = humanDayDiff(c.unlock_on);
  return (
    <div className="capsule">
      <div className="lock-ring">{c.is_unlocked ? <UnlockIcon /> : <LockIcon />}</div>
      <div className="capsule-meta">
        <div className="capsule-title">{c.title || "Капсула"}</div>
        <div className="capsule-sub">
          {c.is_unlocked ? "открыта" : `откроется ${diff} (${formatDayLong(c.unlock_on)})`}
          {" · "}{isMine ? "моя" : "от партнёра"}
        </div>
        {c.is_unlocked && c.body && <div className="capsule-body">{c.body}</div>}
        {c.is_unlocked && !c.body && (
          <div style={{ marginTop: 8 }}>
            <button type="button" className="btn btn--primary btn--compact" onClick={onOpen}>
              <UnlockIcon style={{ width: 14, height: 14 }} /> Открыть
            </button>
          </div>
        )}
      </div>
      <button type="button" className="btn btn--icon btn--ghost" onClick={onDelete} title="Удалить">
        <TrashIcon style={{ width: 14, height: 14 }} />
      </button>
    </div>
  );
}

// ============================================================================
// Milestones (auto-derived)
// ============================================================================

const MILESTONE_DAYS: { d: number; label: string }[] = [
  { d: 30, label: "1 месяц" },
  { d: 100, label: "100 дней" },
  { d: 180, label: "Полгода" },
  { d: 365, label: "1 год" },
  { d: 500, label: "500 дней" },
  { d: 730, label: "2 года" },
  { d: 1000, label: "1000 дней" },
  { d: 1095, label: "3 года" },
  { d: 1825, label: "5 лет" },
  { d: 3650, label: "10 лет" },
];

function MilestonesBlock({ startIso }: { startIso: string | null }) {
  if (!startIso) return null;
  const start = new Date(startIso);
  const today = new Date();
  const totalDays = Math.floor((today.getTime() - start.getTime()) / 86_400_000);
  const upcoming = MILESTONE_DAYS.filter((m) => m.d > totalDays).slice(0, 2);
  const passed = MILESTONE_DAYS.filter((m) => m.d <= totalDays).slice(-1);
  if (!upcoming.length && !passed.length) return null;
  return (
    <section className="glass section">
      <div className="section-head"><h3 className="section-title">Вехи</h3></div>
      {passed.map((m) => {
        const reachedAt = new Date(start);
        reachedAt.setDate(reachedAt.getDate() + m.d);
        return (
          <div className="milestone-card" key={`p-${m.d}`}>
            <div className="milestone-num">{m.label}</div>
            <div>
              <div className="milestone-text">Достигнуто</div>
              <div className="milestone-sub">{formatDateLong(reachedAt.toISOString())}</div>
            </div>
          </div>
        );
      })}
      {upcoming.map((m) => {
        const reachAt = new Date(start);
        reachAt.setDate(reachAt.getDate() + m.d);
        const days = Math.max(0, m.d - totalDays);
        return (
          <div className="milestone-card" key={`u-${m.d}`}>
            <div className="milestone-num">{m.label}</div>
            <div>
              <div className="milestone-text">Через {days} {plural(days, ["день", "дня", "дней"])}</div>
              <div className="milestone-sub">{formatDateLong(reachAt.toISOString())}</div>
            </div>
          </div>
        );
      })}
    </section>
  );
}

// ============================================================================
// Tabs
// ============================================================================

type Tab = "home" | "calendar" | "countdowns" | "wishes" | "capsules";

function Tabbar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const items: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: "home", label: "Главная", icon: <HomeIcon /> },
    { id: "calendar", label: "События", icon: <CalendarIcon /> },
    { id: "countdowns", label: "Счётчики", icon: <HourglassIcon /> },
    { id: "wishes", label: "Желания", icon: <ListIcon /> },
    { id: "capsules", label: "Капсулы", icon: <BellIcon /> },
  ];
  return (
    <div className="tabbar-wrap">
      <div className="tabbar">
        {items.map((it) => (
          <button key={it.id} type="button" className={`tabbar-btn ${tab === it.id ? "tabbar-btn--active" : ""}`} onClick={() => onChange(it.id)}>
            {it.icon}
            <span>{it.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// Welcome screen / invite landing
// ============================================================================

function WelcomeScreen({ onCreate, busy }: { onCreate: () => void; busy: boolean }) {
  return (
    <section className="glass welcome">
      <HeartSymbolLarge className="hero-heart" />
      <h1>Love Counter</h1>
      <p>Считайте время вместе. Отмечайте даты. Стройте планы.</p>
      <button type="button" className="btn btn--primary btn--block" disabled={busy} onClick={onCreate}>
        {busy ? <span className="spinner" /> : <HeartIcon style={{ width: 16, height: 16 }} />} Создать пару
      </button>
      <p style={{ marginTop: 18, fontSize: 12, color: "var(--text-3)" }}>
        После создания пары вы получите ссылку для приглашения партнёра.
      </p>
    </section>
  );
}

function InviteLanding({
  info, busy, error, onAccept, onCancel,
}: {
  info: InviteInfo | null;
  busy: boolean;
  error: string | null;
  onAccept: () => void;
  onCancel: () => void;
}) {
  if (error) {
    return (
      <section className="glass welcome">
        <h1>Не получилось</h1>
        <p>{error}</p>
        <button type="button" className="btn" onClick={onCancel}>Назад</button>
      </section>
    );
  }
  if (!info) {
    return (
      <section className="glass welcome">
        <p>Загружаем приглашение…</p>
      </section>
    );
  }
  if (info.full) {
    return (
      <section className="glass welcome">
        <h1>Пара уже собрана</h1>
        <p>В этой паре уже два участника. Ссылка больше не действительна.</p>
        <button type="button" className="btn" onClick={onCancel}>Хорошо</button>
      </section>
    );
  }
  return (
    <section className="glass welcome">
      <HeartSymbolLarge className="hero-heart" />
      <h1>Вас пригласили</h1>
      <p>{info.inviter_name ? `${info.inviter_name} приглашает вас` : "Партнёр приглашает вас"} стать второй частью пары.</p>
      <button type="button" className="btn btn--primary btn--block" disabled={busy} onClick={onAccept}>
        {busy ? <span className="spinner" /> : <HeartIcon style={{ width: 16, height: 16 }} />} Встать в пару
      </button>
      <button type="button" className="btn btn--ghost btn--compact" onClick={onCancel} style={{ marginTop: 8 }}>Не сейчас</button>
    </section>
  );
}

// ============================================================================
// Main App
// ============================================================================

export default function App() {
  const route = useHashRoute();
  const { toast, show } = useToast();

  const [activePairId, setActivePairId] = useState<string | null>(() => getActivePair()?.pair_id ?? null);
  const [memberToken, setMemberToken] = useState<string | null>(() => getActivePair()?.member_token ?? null);

  const [dashboard, setDashboard] = useState<DashboardDTO | null>(null);
  const [pairLoading, setPairLoading] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);

  const [createBusy, setCreateBusy] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<InviteInfo | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  // modals
  const [dateOpen, setDateOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [eventModal, setEventModal] = useState<{ open: boolean; initial: EventDTO | null; defaultDate: string | null }>({ open: false, initial: null, defaultDate: null });
  const [cdModal, setCdModal] = useState<{ open: boolean; initial: CountdownDTO | null }>({ open: false, initial: null });
  const [capsuleModal, setCapsuleModal] = useState(false);
  const [tab, setTab] = useState<Tab>("home");
  const [calYM, setCalYM] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1 }; });

  const fileInput = useRef<HTMLInputElement>(null);

  const inviteUrl = useMemo(() => {
    if (!dashboard?.pair.invite_token) return null;
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#/invite/${encodeURIComponent(dashboard.pair.invite_token)}`;
  }, [dashboard?.pair.invite_token]);

  // ---- Apply theme to <html>
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-theme", dashboard?.pair.theme ?? "rose");
    html.setAttribute("data-appearance", dashboard?.pair.appearance ?? "dark");
  }, [dashboard?.pair.theme, dashboard?.pair.appearance]);

  // ---- Load + poll dashboard
  const refresh = useCallback(async (token: string) => {
    try {
      const d = await api.getDashboard(token);
      setDashboard(d);
      setPairError(null);
      return d;
    } catch (e) {
      const msg = (e as Error).message;
      setPairError(msg);
      if (msg.toLowerCase().includes("invalid member token")) {
        // stale token; reset
        if (activePairId) removePair(activePairId);
        setActivePairId(null);
        setMemberToken(null);
      }
      return null;
    }
  }, [activePairId]);

  useEffect(() => {
    if (!memberToken) { setDashboard(null); return; }
    setPairLoading(true);
    refresh(memberToken).finally(() => setPairLoading(false));
    const id = window.setInterval(() => { refresh(memberToken); }, 5000);
    return () => window.clearInterval(id);
  }, [memberToken, refresh]);

  // ---- Invite landing fetch
  useEffect(() => {
    if (route.kind !== "invite") { setInviteInfo(null); setInviteError(null); return; }
    api.inspectInvite(route.token)
      .then(setInviteInfo)
      .catch((e) => setInviteError((e as Error).message));
  }, [route]);

  // ---- Actions
  async function handleCreate() {
    setCreateBusy(true);
    try {
      const r = await api.createPair();
      savePair({ pair_id: r.pair_id, member_token: r.member_token });
      setActivePairId(r.pair_id);
      setMemberToken(r.member_token);
      setActivePair(r.pair_id);
      navigate({ kind: "home" });
      show("Пара создана");
    } catch (e) {
      show("Не удалось: " + (e as Error).message);
    } finally {
      setCreateBusy(false);
    }
  }

  async function handleAcceptInvite(token: string) {
    setAcceptBusy(true);
    try {
      const r = await api.joinPair(token);
      savePair({ pair_id: r.pair_id, member_token: r.member_token });
      setActivePairId(r.pair_id);
      setMemberToken(r.member_token);
      setActivePair(r.pair_id);
      navigate({ kind: "home" });
      show("Вы в паре");
    } catch (e) {
      setInviteError((e as Error).message);
    } finally {
      setAcceptBusy(false);
    }
  }

  function copyInviteUrl() {
    if (!inviteUrl) return;
    navigator.clipboard.writeText(inviteUrl).then(() => show("Ссылка скопирована"))
      .catch(() => show("Не удалось скопировать"));
  }

  async function patchAppearance(p: { theme?: ThemeName; appearance?: Appearance }) {
    if (!memberToken) return;
    try {
      const updated = await api.updateAppearance(memberToken, p);
      setDashboard((d) => d ? { ...d, pair: updated } : d);
    } catch (e) { show((e as Error).message); }
  }

  async function handlePickPhoto() {
    fileInput.current?.click();
  }

  async function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    if (!memberToken) return;
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const updated = await api.uploadPhoto(memberToken, f);
      setDashboard((d) => d ? { ...d, pair: updated } : d);
      show("Фото обновлено");
    } catch (err) { show((err as Error).message); }
  }

  async function handleRemovePhoto() {
    if (!memberToken) return;
    try {
      const updated = await api.deletePhoto(memberToken);
      setDashboard((d) => d ? { ...d, pair: updated } : d);
    } catch (err) { show((err as Error).message); }
  }

  async function handleSetName(name: string | null) {
    if (!memberToken) return;
    const updated = await api.updateMe(memberToken, { name });
    setDashboard((d) => d ? { ...d, pair: updated } : d);
    show("Имя сохранено");
  }

  async function handleSetDate(iso: string | null) {
    if (!memberToken) return;
    const updated = await api.updateStartDate(memberToken, iso);
    setDashboard((d) => d ? { ...d, pair: updated } : d);
    show("Дата сохранена");
  }

  // ---- Events
  async function saveEvent(body: Omit<EventDTO, "id" | "created_at" | "created_by_slot">) {
    if (!memberToken) return;
    if (eventModal.initial) {
      await api.updateEvent(memberToken, eventModal.initial.id, body);
    } else {
      await api.createEvent(memberToken, body);
    }
    await refresh(memberToken);
    show("Событие сохранено");
  }
  async function deleteEvent() {
    if (!memberToken || !eventModal.initial) return;
    await api.deleteEvent(memberToken, eventModal.initial.id);
    await refresh(memberToken);
    show("Удалено");
  }

  // ---- Countdowns
  async function saveCountdown(body: Omit<CountdownDTO, "id" | "created_at" | "created_by_slot">) {
    if (!memberToken) return;
    if (cdModal.initial) {
      await api.updateCountdown(memberToken, cdModal.initial.id, body);
    } else {
      await api.createCountdown(memberToken, body);
    }
    await refresh(memberToken);
    show("Счётчик сохранён");
  }
  async function deleteCountdown() {
    if (!memberToken || !cdModal.initial) return;
    await api.deleteCountdown(memberToken, cdModal.initial.id);
    await refresh(memberToken);
    show("Удалено");
  }

  // ---- Wishes
  async function addWish(title: string) {
    if (!memberToken) return;
    await api.createWish(memberToken, title);
    await refresh(memberToken);
  }
  async function toggleWish(w: WishDTO) {
    if (!memberToken) return;
    await api.updateWish(memberToken, w.id, { done: !w.done });
    await refresh(memberToken);
  }
  async function deleteWish(w: WishDTO) {
    if (!memberToken) return;
    await api.deleteWish(memberToken, w.id);
    await refresh(memberToken);
  }

  // ---- Capsules
  async function addCapsule(body: { title: string | null; body: string; unlock_on: string }) {
    if (!memberToken) return;
    await api.createCapsule(memberToken, body);
    await refresh(memberToken);
    show("Капсула запечатана");
  }
  async function openCapsule(c: CapsuleDTO) {
    if (!memberToken) return;
    await api.openCapsule(memberToken, c.id);
    await refresh(memberToken);
  }
  async function deleteCapsule(c: CapsuleDTO) {
    if (!memberToken) return;
    await api.deleteCapsule(memberToken, c.id);
    await refresh(memberToken);
  }

  // ============================================================================
  // Render
  // ============================================================================

  // Routes that don't require a session: invite landing
  if (route.kind === "invite") {
    return (
      <div className="app">
        <ParallaxOrbs />
        <div className="shell">
          <header className="app-header">
            <span className="brand"><HeartIcon className="heart-mini" /> Love Counter</span>
          </header>
          <InviteLanding
            info={inviteInfo}
            busy={acceptBusy}
            error={inviteError}
            onAccept={() => handleAcceptInvite(route.token)}
            onCancel={() => navigate({ kind: "home" })}
          />
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  // Logged out / no active pair
  if (!memberToken) {
    return (
      <div className="app">
        <ParallaxOrbs />
        <div className="shell">
          <header className="app-header">
            <span className="brand"><HeartIcon className="heart-mini" /> Love Counter</span>
          </header>
          <WelcomeScreen onCreate={handleCreate} busy={createBusy} />
          <PairSwitcher activeId={activePairId} onSwitch={(p) => {
            setActivePair(p.pair_id);
            setActivePairId(p.pair_id);
            setMemberToken(p.member_token);
          }} onLeaveCurrent={() => {}} />
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="app">
        <ParallaxOrbs />
        <div className="shell">
          <header className="app-header">
            <span className="brand"><HeartIcon className="heart-mini" /> Love Counter</span>
          </header>
          <section className="glass welcome">
            {pairLoading ? <p><span className="spinner" /> Загружаем…</p> : <p>{pairError ?? "Загружаем…"}</p>}
          </section>
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  const { pair, events, countdowns, wishes, capsules } = dashboard;
  const me = pair.members.find((m) => m.slot === pair.me_slot) ?? null;

  // Upcoming events sorted by next occurrence
  const upcoming = [...events]
    .map((e) => ({ e, n: nextOccurrence(e) }))
    .sort((a, b) => a.n.localeCompare(b.n))
    .slice(0, 5)
    .map((x) => x.e);

  return (
    <div className="app">
      <ParallaxOrbs />
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={onFileChosen} />
      <div className="shell">
        <header className="app-header">
          <span className="brand"><HeartIcon className="heart-mini" /> Love Counter</span>
          <div className="app-header-actions">
            <button type="button" className="btn btn--icon" title="Оформление" onClick={() => setThemeOpen(true)}>
              <PaletteIcon />
            </button>
            <button type="button" className="btn btn--icon" title="Выйти" onClick={() => {
              if (activePairId) removePair(activePairId);
              setActivePairId(null);
              setMemberToken(null);
              setDashboard(null);
            }}>
              <PersonIcon />
            </button>
          </div>
        </header>

        {tab === "home" && (
          <>
            <PairCard
              pair={pair}
              onPickPhoto={handlePickPhoto}
              onRemovePhoto={handleRemovePhoto}
              onEditName={() => setNameOpen(true)}
              onPickDate={() => setDateOpen(true)}
            />
            <div style={{ height: 16 }} />
            <CounterCard startIso={pair.start_date} onPickDate={() => setDateOpen(true)} />

            {inviteUrl && (
              <>
                <div style={{ height: 16 }} />
                <InviteStrip inviteUrl={inviteUrl} onCopy={copyInviteUrl} />
              </>
            )}

            {upcoming.length > 0 && (
              <section className="glass section">
                <div className="section-head">
                  <h3 className="section-title">Ближайшие события</h3>
                  <button type="button" className="linkish" onClick={() => setTab("calendar")}>Все</button>
                </div>
                <EventsListBlock title="" events={upcoming} onEdit={(e) => setEventModal({ open: true, initial: e, defaultDate: null })} />
              </section>
            )}

            {countdowns.length > 0 && (
              <section className="glass section">
                <div className="section-head">
                  <h3 className="section-title">Счётчики</h3>
                  <button type="button" className="linkish" onClick={() => setTab("countdowns")}>Все</button>
                </div>
                {countdowns.slice(0, 2).map((cd) => (
                  <CountdownCard key={cd.id} cd={cd} onEdit={() => setCdModal({ open: true, initial: cd })} />
                ))}
              </section>
            )}

            <MilestonesBlock startIso={pair.start_date} />
          </>
        )}

        {tab === "calendar" && (
          <section className="glass section">
            <div className="section-head">
              <h3 className="section-title">Календарь событий</h3>
              <button type="button" className="btn btn--primary btn--compact"
                onClick={() => setEventModal({ open: true, initial: null, defaultDate: null })}>
                <PlusIcon style={{ width: 14, height: 14 }} /> Событие
              </button>
            </div>
            <CalendarMonth
              ymd={calYM}
              events={events}
              onPrev={() => setCalYM(({ y, m }) => m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 })}
              onNext={() => setCalYM(({ y, m }) => m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 })}
              onPickDate={(d) => setEventModal({ open: true, initial: null, defaultDate: d })}
            />
            <EventsListBlock title="Ближайшие" events={upcoming} onEdit={(e) => setEventModal({ open: true, initial: e, defaultDate: null })} />
            {events.length === 0 && (
              <div className="empty"><strong>Пока ничего</strong>Добавьте годовщины, дни рождения, поездки.</div>
            )}
          </section>
        )}

        {tab === "countdowns" && (
          <section className="glass section">
            <div className="section-head">
              <h3 className="section-title">Кастомные счётчики</h3>
              <button type="button" className="btn btn--primary btn--compact"
                onClick={() => setCdModal({ open: true, initial: null })}>
                <PlusIcon style={{ width: 14, height: 14 }} /> Счётчик
              </button>
            </div>
            {countdowns.length === 0 && (
              <div className="empty"><strong>Нет счётчиков</strong>Например: «До дембеля Серёжи» или «До поездки в Грузию».</div>
            )}
            {countdowns.map((cd) => (
              <CountdownCard key={cd.id} cd={cd} onEdit={() => setCdModal({ open: true, initial: cd })} />
            ))}
          </section>
        )}

        {tab === "wishes" && (
          <WishlistView
            wishes={wishes}
            onAdd={addWish}
            onToggle={toggleWish}
            onDelete={deleteWish}
          />
        )}

        {tab === "capsules" && (
          <section className="glass section">
            <div className="section-head">
              <h3 className="section-title">Капсулы</h3>
              <button type="button" className="btn btn--primary btn--compact" onClick={() => setCapsuleModal(true)}>
                <PlusIcon style={{ width: 14, height: 14 }} /> Капсула
              </button>
            </div>
            {capsules.length === 0 && (
              <div className="empty"><strong>Капсул пока нет</strong>Запишите сообщение, которое раскроется в выбранную дату — у обоих.</div>
            )}
            {capsules.map((c) => (
              <CapsuleCard
                key={c.id}
                c={c}
                mySlot={pair.me_slot}
                onOpen={() => openCapsule(c)}
                onDelete={() => deleteCapsule(c)}
              />
            ))}
          </section>
        )}

        <PairSwitcher
          activeId={activePairId}
          onSwitch={(p) => {
            setActivePair(p.pair_id);
            setActivePairId(p.pair_id);
            setMemberToken(p.member_token);
          }}
          onLeaveCurrent={() => {
            if (activePairId) removePair(activePairId);
            setActivePairId(null);
            setMemberToken(null);
            setDashboard(null);
          }}
        />
      </div>

      <Tabbar tab={tab} onChange={setTab} />

      {/* modals */}
      <DateModal open={dateOpen} current={pair.start_date} onClose={() => setDateOpen(false)} onSubmit={async (iso) => { await handleSetDate(iso); }} />
      <NameModal open={nameOpen} current={me?.name ?? null} onClose={() => setNameOpen(false)} onSubmit={handleSetName} />
      <ThemePicker open={themeOpen} onClose={() => setThemeOpen(false)} current={pair.theme} appearance={pair.appearance} onChange={patchAppearance} />
      <EventModal
        open={eventModal.open}
        initial={eventModal.initial}
        defaultDate={eventModal.defaultDate}
        onClose={() => setEventModal({ open: false, initial: null, defaultDate: null })}
        onSubmit={saveEvent}
        onDelete={eventModal.initial ? deleteEvent : undefined}
      />
      <CountdownModal
        open={cdModal.open}
        initial={cdModal.initial}
        onClose={() => setCdModal({ open: false, initial: null })}
        onSubmit={saveCountdown}
        onDelete={cdModal.initial ? deleteCountdown : undefined}
      />
      <CapsuleModal open={capsuleModal} onClose={() => setCapsuleModal(false)} onSubmit={addCapsule} />

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

// ============================================================================
// Pair switcher (rare; multi-pair support)
// ============================================================================

function PairSwitcher({
  activeId, onSwitch, onLeaveCurrent,
}: {
  activeId: string | null;
  onSwitch: (p: { pair_id: string; member_token: string }) => void;
  onLeaveCurrent: () => void;
}) {
  const all = listPairs();
  if (all.length <= 1) return null;
  return (
    <section className="glass section" style={{ marginTop: 18 }}>
      <div className="section-head"><h3 className="section-title">Мои пары</h3></div>
      {all.map((p) => (
        <div key={p.pair_id} className="event-row">
          <span className="event-pill" data-c="rose" />
          <span className="event-meta">
            <div className="event-title">{p.pair_id.slice(0, 6)}…</div>
            <div className="event-meta-sub">{new Date(p.saved_at).toLocaleDateString()}</div>
          </span>
          {p.pair_id === activeId ? (
            <button type="button" className="btn btn--ghost btn--compact" onClick={onLeaveCurrent}>Выйти</button>
          ) : (
            <button type="button" className="btn btn--compact" onClick={() => onSwitch({ pair_id: p.pair_id, member_token: p.member_token })}>Переключиться</button>
          )}
        </div>
      ))}
    </section>
  );
}
