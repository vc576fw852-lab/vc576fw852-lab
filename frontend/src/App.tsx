import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, absoluteUrl, type PairDTO, type InviteInfo } from "./api";
import {
  getActivePair,
  listPairs,
  removePair,
  savePair,
  setActivePair,
} from "./storage";
import { useCounter } from "./useCounter";
import {
  formatDateLong,
  formatDateTimeLong,
  isoToLocalInput,
  localInputToIso,
} from "./format";
import {
  CalendarIcon,
  CameraIcon,
  CheckIcon,
  CopyIcon,
  HeartIcon,
  HeartSymbolLarge,
  LinkIcon,
  MessageIcon,
  PencilIcon,
  PersonIcon,
  ShareIcon,
  TrashIcon,
} from "./icons";

// ---------- routing (hash-based, tiny) ----------

type Route =
  | { kind: "home" }
  | { kind: "invite"; token: string }
  | { kind: "new" };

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

// ---------- toast helper ----------

function useToast() {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const show = useCallback((msg: string) => {
    setToast(msg);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );
  return { toast, show };
}

// ---------- Modal ----------

function Modal({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-scrim" onClick={onClose}>
      <div
        className="modal glass"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

// ---------- Avatar ----------

function Avatar({
  self,
  name,
  photoUrl,
  onPickPhoto,
  onEditName,
  onRemovePhoto,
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
    return parts
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join("");
  }, [name]);

  const bgStyle = url
    ? { backgroundImage: `url(${url})` }
    : undefined;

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
        <button
          type="button"
          className="btn btn--ghost btn--compact"
          onClick={onRemovePhoto}
          style={{ marginTop: -2 }}
        >
          <TrashIcon style={{ width: 14, height: 14 }} /> Убрать фото
        </button>
      )}
    </div>
  );
}

// ---------- Counter cell ----------

function CounterCell({ value, label }: { value: number; label: string }) {
  return (
    <div className="counter-cell">
      <div className="counter-cell-value">{value}</div>
      <div className="counter-cell-label">{label}</div>
    </div>
  );
}

// ---------- Share card ----------

function ShareCard({
  inviteToken,
  inviteUrl,
  firstName,
  onCopy,
}: {
  inviteToken: string;
  inviteUrl: string;
  firstName: string | null;
  onCopy: (msg: string) => void;
}) {
  void inviteToken;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      onCopy("Ссылка скопирована");
    } catch {
      onCopy("Не удалось скопировать");
    }
  };

  const shareText = firstName
    ? `${firstName} приглашает тебя в Love Counter. Открой ссылку, чтобы встать в пару: ${inviteUrl}`
    : `Приглашение в Love Counter. Открой ссылку, чтобы встать в пару: ${inviteUrl}`;

  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Love Counter",
          text: shareText,
          url: inviteUrl,
        });
      } catch {
        /* user dismissed */
      }
    } else {
      copy();
    }
  };

  const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(
    inviteUrl,
  )}&text=${encodeURIComponent("Приглашение в Love Counter")}`;
  const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const mailUrl = `mailto:?subject=${encodeURIComponent(
    "Love Counter — приглашение в пару",
  )}&body=${encodeURIComponent(shareText)}`;

  return (
    <section className="glass share-card fade-in">
      <div className="share-title">
        <h3>Пригласить партнёра</h3>
        <button
          type="button"
          className="btn btn--glass btn--compact"
          onClick={nativeShare}
          title="Поделиться"
        >
          <ShareIcon style={{ width: 15, height: 15 }} /> Поделиться
        </button>
      </div>
      <p className="share-sub">
        Отправьте партнёру эту персональную ссылку — как только он откроет её и
        нажмёт «Встать в пару», вы окажетесь вместе в одном счётчике.
      </p>
      <div className="share-link-row">
        <div className="share-link-input" title={inviteUrl}>
          {inviteUrl}
        </div>
        <button
          type="button"
          className="btn btn--glass btn--compact"
          onClick={copy}
          title="Скопировать ссылку"
        >
          <CopyIcon style={{ width: 15, height: 15 }} /> Копировать
        </button>
      </div>
      <div className="share-methods">
        <a
          className="share-method"
          href={tgUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <LinkIcon /> Telegram
        </a>
        <a
          className="share-method"
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageIcon /> WhatsApp
        </a>
        <a className="share-method" href={mailUrl}>
          <MessageIcon /> Почта
        </a>
      </div>
    </section>
  );
}

// ---------- Welcome screen ----------

function Welcome({
  onCreate,
  onSwitchPair,
  busy,
}: {
  onCreate: () => void;
  onSwitchPair?: () => void;
  busy: boolean;
}) {
  return (
    <section className="glass hero fade-in">
      <HeartSymbolLarge className="hero-symbol" />
      <h1>Love Counter</h1>
      <p>
        Считайте секунды, которые вы уже вместе. Создайте пару, пригласите
        партнёра по ссылке — и обновляйте общий счётчик с любого устройства.
      </p>
      <div className="hero-actions">
        <button
          className="btn btn--primary"
          onClick={onCreate}
          disabled={busy}
        >
          <HeartIcon style={{ width: 16, height: 16 }} /> Создать пару
        </button>
        {onSwitchPair && (
          <button className="btn btn--glass" onClick={onSwitchPair}>
            У меня уже есть пара
          </button>
        )}
      </div>
    </section>
  );
}

// ---------- Date editor ----------

function DateEditor({
  open,
  initial,
  onClose,
  onSave,
  onClear,
}: {
  open: boolean;
  initial: string | null;
  onClose: () => void;
  onSave: (iso: string) => void;
  onClear?: () => void;
}) {
  const [value, setValue] = useState<string>("");
  useEffect(() => {
    if (open) setValue(isoToLocalInput(initial));
  }, [open, initial]);

  const save = () => {
    const iso = localInputToIso(value);
    if (iso) onSave(iso);
  };

  return (
    <Modal open={open} onClose={onClose}>
      <h3>Дата начала отношений</h3>
      <p>
        Выберите любой значимый для вас момент — день знакомства, первое
        свидание, первый поцелуй.
      </p>
      <div className="field">
        <label htmlFor="start-date">Дата и время</label>
        <input
          id="start-date"
          type="datetime-local"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
      <div className="modal-actions">
        {initial && onClear && (
          <button
            className="btn btn--ghost btn--danger btn--compact"
            onClick={onClear}
            style={{ marginRight: "auto" }}
          >
            Убрать дату
          </button>
        )}
        <button className="btn btn--glass btn--compact" onClick={onClose}>
          Отмена
        </button>
        <button
          className="btn btn--primary btn--compact"
          onClick={save}
          disabled={!value}
        >
          <CheckIcon style={{ width: 15, height: 15 }} /> Сохранить
        </button>
      </div>
    </Modal>
  );
}

// ---------- Name editor ----------

function NameEditor({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: string | null;
  onClose: () => void;
  onSave: (name: string | null) => void;
}) {
  const [value, setValue] = useState("");
  useEffect(() => {
    if (open) setValue(initial ?? "");
  }, [open, initial]);
  return (
    <Modal open={open} onClose={onClose}>
      <h3>Как вас зовут?</h3>
      <p>Имя увидит ваш партнёр. Можно использовать никнейм.</p>
      <div className="field">
        <label htmlFor="my-name">Ваше имя</label>
        <input
          id="my-name"
          type="text"
          value={value}
          maxLength={40}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Например, Алиса"
          autoFocus
        />
      </div>
      <div className="modal-actions">
        <button className="btn btn--glass btn--compact" onClick={onClose}>
          Отмена
        </button>
        <button
          className="btn btn--primary btn--compact"
          onClick={() => onSave(value.trim() ? value.trim() : null)}
        >
          <CheckIcon style={{ width: 15, height: 15 }} /> Сохранить
        </button>
      </div>
    </Modal>
  );
}

// ---------- Pair switcher ----------

function PairSwitcher({
  open,
  onClose,
  onSwitch,
  onStartOver,
  activeId,
}: {
  open: boolean;
  onClose: () => void;
  onSwitch: (pairId: string) => void;
  onStartOver: () => void;
  activeId: string | null;
}) {
  const pairs = listPairs();
  return (
    <Modal open={open} onClose={onClose}>
      <h3>Мои пары</h3>
      <p>
        Эти пары сохранены на этом устройстве. Ссылку-приглашение можно
        открывать на любом устройстве партнёра.
      </p>
      <div className="stack-sm">
        {pairs.length === 0 && (
          <div className="dim" style={{ fontSize: 13.5 }}>
            На этом устройстве ещё нет сохранённых пар.
          </div>
        )}
        {pairs.map((p) => (
          <div
            key={p.pair_id}
            className="glass glass--quiet"
            style={{
              padding: "12px 14px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                Пара {p.pair_id.slice(0, 8)}…
                {p.pair_id === activeId ? "  (активна)" : ""}
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                Сохранена {new Date(p.saved_at).toLocaleDateString()}
              </span>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {p.pair_id !== activeId && (
                <button
                  className="btn btn--glass btn--compact"
                  onClick={() => onSwitch(p.pair_id)}
                >
                  Открыть
                </button>
              )}
              <button
                className="btn btn--ghost btn--compact btn--danger"
                onClick={() => {
                  removePair(p.pair_id);
                  if (p.pair_id === activeId) onStartOver();
                  else onClose();
                }}
                title="Забыть эту пару на этом устройстве"
              >
                <TrashIcon style={{ width: 14, height: 14 }} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="modal-actions">
        <button className="btn btn--glass btn--compact" onClick={onClose}>
          Закрыть
        </button>
      </div>
    </Modal>
  );
}

// ---------- Counter screen ----------

function CounterScreen({
  pair,
  token,
  onRefresh,
  onStartOver,
  onToast,
}: {
  pair: PairDTO;
  token: string;
  onRefresh: () => void;
  onStartOver: () => void;
  onToast: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [showDate, setShowDate] = useState(false);
  const [showName, setShowName] = useState(false);
  const [showPairs, setShowPairs] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const me = pair.members.find((m) => m.slot === pair.me_slot) ?? null;
  const partner = pair.members.find((m) => m.slot !== pair.me_slot) ?? null;
  const slotOrdered = [1, 2].map(
    (s) => pair.members.find((m) => m.slot === s) ?? null,
  );

  const counter = useCounter(pair.start_date);

  const inviteUrl = pair.invite_token
    ? `${window.location.origin}/#/invite/${pair.invite_token}`
    : null;

  const pickPhoto = () => fileInput.current?.click();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so same file can be picked again
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      onToast("Это не изображение");
      return;
    }
    try {
      setBusy(true);
      await api.uploadPhoto(token, file);
      onToast("Фото обновлено");
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    try {
      setBusy(true);
      await api.deletePhoto(token);
      onToast("Фото удалено");
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveDate = async (iso: string | null) => {
    try {
      setBusy(true);
      await api.updateStartDate(token, iso);
      onToast(iso ? "Дата обновлена" : "Дата убрана");
      setShowDate(false);
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveName = async (name: string | null) => {
    try {
      setBusy(true);
      await api.updateMe(token, { name });
      onToast("Имя обновлено");
      setShowName(false);
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stage">
      <div className="top-bar">
        <div className="brand">
          <HeartSymbolLarge className="brand-mark" />
          <span>Love Counter</span>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button
            className="btn btn--ghost btn--compact"
            onClick={() => setShowPairs(true)}
            title="Мои пары"
          >
            Мои пары
          </button>
        </div>
      </div>

      <section className="glass pair-card fade-in">
        <div className="avatar-row">
          <Avatar
            self={slotOrdered[0]?.slot === pair.me_slot}
            name={slotOrdered[0]?.name ?? null}
            photoUrl={slotOrdered[0]?.photo_url ?? null}
            onPickPhoto={pickPhoto}
            onEditName={() => setShowName(true)}
            onRemovePhoto={slotOrdered[0]?.photo_url ? removePhoto : undefined}
          />
          <HeartIcon className="heart-between" />
          <Avatar
            self={slotOrdered[1]?.slot === pair.me_slot}
            name={slotOrdered[1]?.name ?? null}
            photoUrl={slotOrdered[1]?.photo_url ?? null}
            onPickPhoto={pickPhoto}
            onEditName={() => setShowName(true)}
            onRemovePhoto={slotOrdered[1]?.photo_url ? removePhoto : undefined}
          />
        </div>
        <button
          type="button"
          className="date-chip"
          onClick={() => setShowDate(true)}
        >
          <CalendarIcon />
          <span>{formatDateLong(pair.start_date)}</span>
          <PencilIcon style={{ width: 12, height: 12, opacity: 0.7 }} />
        </button>
      </section>

      <section className="glass counter-card fade-in">
        <div className="counter-heading">
          <span className="counter-heading-label">ВМЕСТЕ УЖЕ</span>
          <span className="counter-heading-title">
            {counter
              ? counter.future
                ? "Отсчёт до начала"
                : `${counter.totalDays.toLocaleString()} дней`
              : "Выберите дату начала"}
          </span>
        </div>
        {counter ? (
          <>
            <div className="counter-grid">
              <CounterCell value={counter.years} label="лет" />
              <CounterCell value={counter.months} label="мес" />
              <CounterCell value={counter.days} label="дней" />
              <CounterCell value={counter.hours} label="часов" />
              <CounterCell value={counter.minutes} label="минут" />
              <CounterCell value={counter.seconds} label="секунд" />
            </div>
            <div className="counter-tagline">
              С {formatDateTimeLong(pair.start_date)}
              {counter.future ? " — ещё впереди" : ""}
            </div>
          </>
        ) : (
          <div className="counter-empty">
            Нажмите на дату выше, чтобы выбрать момент, с которого начался ваш
            счётчик.
          </div>
        )}
      </section>

      {inviteUrl && (
        <ShareCard
          inviteToken={pair.invite_token ?? ""}
          inviteUrl={inviteUrl}
          firstName={me?.name ?? null}
          onCopy={onToast}
        />
      )}

      {!inviteUrl && partner && (
        <section className="glass card fade-in">
          <div className="row row--between">
            <div>
              <div style={{ fontSize: 13, color: "var(--ink-faint)" }}>
                ПАРА
              </div>
              <div style={{ fontWeight: 600, fontSize: 16 }}>
                Вы и {partner.name?.trim() || "партнёр"}
              </div>
            </div>
            <button
              className="btn btn--ghost btn--compact"
              onClick={onStartOver}
              title="Выйти из пары на этом устройстве"
            >
              Выйти на этом устройстве
            </button>
          </div>
        </section>
      )}

      <div className="footer-note">
        Обновления появляются автоматически. Ссылка-приглашение одноразовая —
        делитесь ею только с партнёром.
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden-file"
        onChange={onFile}
        disabled={busy}
      />

      <DateEditor
        open={showDate}
        initial={pair.start_date}
        onClose={() => setShowDate(false)}
        onSave={saveDate}
        onClear={() => saveDate(null)}
      />
      <NameEditor
        open={showName}
        initial={me?.name ?? null}
        onClose={() => setShowName(false)}
        onSave={saveName}
      />
      <PairSwitcher
        open={showPairs}
        onClose={() => setShowPairs(false)}
        activeId={pair.id}
        onSwitch={(id) => {
          setActivePair(id);
          setShowPairs(false);
          navigate({ kind: "home" });
          window.location.reload();
        }}
        onStartOver={() => {
          setShowPairs(false);
          onStartOver();
        }}
      />
    </div>
  );
}

// ---------- Invite landing ----------

function InviteLanding({
  token,
  onJoined,
  onToast,
}: {
  token: string;
  onJoined: (pairId: string, memberToken: string) => void;
  onToast: (msg: string) => void;
}) {
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .inspectInvite(token)
      .then((data) => {
        if (!cancelled) setInfo(data);
      })
      .catch((err) => {
        if (!cancelled) setError((err as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const join = async () => {
    try {
      setJoining(true);
      const res = await api.joinPair(token);
      savePair(res);
      onToast("Вы в паре");
      onJoined(res.pair_id, res.member_token);
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setJoining(false);
    }
  };

  if (error) {
    return (
      <section className="glass hero fade-in">
        <h1>Приглашение не найдено</h1>
        <p>
          Возможно, ссылка устарела или была набрана с ошибкой. Попросите
          партнёра сгенерировать новую.
        </p>
        <div className="hero-actions">
          <button
            className="btn btn--glass"
            onClick={() => navigate({ kind: "home" })}
          >
            На главную
          </button>
        </div>
      </section>
    );
  }

  if (!info) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  if (info.full) {
    return (
      <section className="glass hero fade-in">
        <h1>Пара уже собрана</h1>
        <p>
          Эта ссылка больше не работает — партнёр уже принял приглашение.
          Попросите его создать новое, если это ошибка.
        </p>
        <div className="hero-actions">
          <button
            className="btn btn--glass"
            onClick={() => navigate({ kind: "home" })}
          >
            На главную
          </button>
        </div>
      </section>
    );
  }

  const photo = absoluteUrl(info.inviter_photo_url);

  return (
    <section className="glass invite-intro fade-in">
      <HeartSymbolLarge className="hero-symbol" />
      <h1 style={{ fontSize: 34, margin: 0, letterSpacing: "-0.03em" }}>
        Вас пригласили в пару
      </h1>
      <p className="dim" style={{ fontSize: 15, maxWidth: 36 + "ch" }}>
        Примите приглашение, чтобы открыть общий счётчик. Вы сможете загрузить
        свою фотографию и вместе выбрать дату начала отношений.
      </p>
      {(info.inviter_name || photo) && (
        <div className="invite-inviter">
          <div
            className="inviter-photo"
            style={photo ? { backgroundImage: `url(${photo})` } : undefined}
          />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 11, color: "var(--ink-faint)" }}>
              ПРИГЛАШАЕТ
            </span>
            <span style={{ fontWeight: 600 }}>
              {info.inviter_name || "Ваш партнёр"}
            </span>
          </div>
        </div>
      )}
      <div className="hero-actions">
        <button
          className="btn btn--primary"
          onClick={join}
          disabled={joining}
        >
          <HeartIcon style={{ width: 16, height: 16 }} />
          {joining ? "Подключаемся…" : "Встать в пару"}
        </button>
        <button
          className="btn btn--glass"
          onClick={() => navigate({ kind: "home" })}
        >
          Позже
        </button>
      </div>
    </section>
  );
}

// ---------- root App ----------

export default function App() {
  const route = useHashRoute();
  const { toast, show } = useToast();

  const [active, setActive] = useState(() => getActivePair());
  const [pair, setPair] = useState<PairDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadActive = useCallback(async () => {
    const stored = getActivePair();
    setActive(stored);
    if (!stored) {
      setPair(null);
      return;
    }
    try {
      setLoading(true);
      const data = await api.getMyPair(stored.member_token);
      setPair(data);
      setError(null);
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      if (/token/i.test(msg)) {
        removePair(stored.pair_id);
        setActive(null);
        setPair(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial + route-change load of the active pair
  useEffect(() => {
    if (route.kind === "home" || route.kind === "new") {
      loadActive();
    }
  }, [route, loadActive]);

  // Background polling so both partners stay in sync
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      api
        .getMyPair(active.member_token)
        .then((data) => setPair(data))
        .catch(() => {
          /* silent */
        });
    }, 5000);
    return () => window.clearInterval(id);
  }, [active]);

  const createPair = async () => {
    try {
      setCreating(true);
      const res = await api.createPair();
      savePair({ pair_id: res.pair_id, member_token: res.member_token });
      setActive({ pair_id: res.pair_id, member_token: res.member_token, saved_at: Date.now() });
      const data = await api.getMyPair(res.member_token);
      setPair(data);
      show("Пара создана");
      navigate({ kind: "home" });
    } catch (err) {
      show((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const startOver = () => {
    if (active) removePair(active.pair_id);
    setActive(null);
    setPair(null);
    show("Пара отключена");
    navigate({ kind: "home" });
  };

  // ----- route dispatch -----

  if (route.kind === "invite") {
    return (
      <div className="app-shell">
        <InviteLanding
          token={route.token}
          onJoined={async () => {
            await loadActive();
            navigate({ kind: "home" });
          }}
          onToast={show}
        />
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  if (loading && !pair) {
    return (
      <div className="app-shell">
        <div className="loading">
          <div className="spinner" />
        </div>
      </div>
    );
  }

  if (!active || !pair) {
    return (
      <div className="app-shell">
        <Welcome onCreate={createPair} busy={creating} />
        {error && <div className="banner-error">{error}</div>}
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <CounterScreen
        pair={pair}
        token={active.member_token}
        onRefresh={loadActive}
        onStartOver={startOver}
        onToast={show}
      />
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
