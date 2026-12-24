import { DisplayNameSchema, EmailSignInBody, tmdbImage, type HistoryEntry } from "@pickflix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, LogOut, Mail, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { MovieMeta, Avatar, Empty, JustWatch, Poster } from "../components/bits";
import { toast } from "../components/Toasts";
import { api, errorMessage } from "../lib/api";
import { plural, relativeDay } from "../lib/format";
import { meKey, useEmailSignIn, useMe, useUpdateMe } from "../lib/session";

const REGIONS = ["US", "GB", "CA", "AU", "IE", "NZ", "DE", "FR", "ES", "IT", "NL", "SE", "BR", "MX", "IN", "JP", "KR", "VN"];

export function HistoryList({ rooms, showGroupLinks = true }: { rooms: HistoryEntry[]; showGroupLinks?: boolean }) {
  return (
    <ul className="history">
      {rooms.map((r) => (
        <li key={r.code} className="history__item">
          {r.winner ? <Poster movie={r.winner} size="w185" className="history__poster" /> : <div className="poster history__poster" />}
          <div className="history__body">
            <p className="hint">
              {relativeDay(r.finishedAt)} · {r.name}
            </p>
            <h3 className="display history__title">{r.winner?.title ?? "No winner"}</h3>
            {r.winner ? <p className="hint"><MovieMeta movie={r.winner} /></p> : null}
            <p className="history__crew">
              <Users size={14} aria-hidden="true" /> {r.memberNames.join(", ")}
            </p>
            <div className="history__tags">
              {r.pickedByMe ? <span className="chip chip--mint">your pick won</span> : null}
              {r.watched ? <span className="chip">watched</span> : null}
              {showGroupLinks ? (
                <Link to={`/me/groups/${r.groupId}`} className="history__group">
                  This crew's history
                </Link>
              ) : null}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Profile() {
  const me = useMe();
  const user = me.data!;
  const update = useUpdateMe();
  const [name, setName] = useState(user.name);
  const [nameErr, setNameErr] = useState<string | null>(null);

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = DisplayNameSchema.safeParse(name);
    if (!parsed.success) return setNameErr(parsed.error.issues[0]?.message ?? "Pick a name");
    setNameErr(null);
    try {
      await update.mutateAsync({ name: parsed.data });
      toast("Name saved.");
    } catch (err) {
      setNameErr(errorMessage(err));
    }
  };

  return (
    <section className="panel me__block" aria-labelledby="profile-title">
      <div className="me__id">
        <Avatar member={{ userId: user.id, name: user.name }} size={64} />
        <div>
          <h1 id="profile-title" className="display me__name">
            {user.name}
          </h1>
          <p className="hint">{user.isGuest ? "Playing as a guest" : user.email}</p>
        </div>
      </div>
      <form className="me__row" onSubmit={saveName}>
        <label className="field" style={{ flex: 1 }}>
          <span>Display name</span>
          <input className="input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn btn--primary" disabled={update.isPending || name.trim() === user.name}>
          Save
        </button>
      </form>
      {nameErr ? <p className="field-error">{nameErr}</p> : null}
      <label className="field">
        <span>Country (for where to stream)</span>
        <select
          className="select"
          value={user.region}
          onChange={(e) =>
            update.mutate(
              { region: e.target.value },
              { onError: (err) => toast(errorMessage(err), "error") },
            )
          }
        >
          {(REGIONS.includes(user.region) ? REGIONS : [user.region, ...REGIONS]).map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
    </section>
  );
}

function Services() {
  const user = useMe().data!;
  const update = useUpdateMe();
  const providers = useQuery({
    queryKey: ["providers", user.region],
    queryFn: () => api.providers(user.region),
    staleTime: Infinity,
  });
  const [showAll, setShowAll] = useState(false);
  const mine = new Set(user.services);
  const list = providers.data?.providers ?? [];
  const shown = showAll ? list : list.slice(0, 18);

  const toggle = (id: number) => {
    const next = mine.has(id) ? user.services.filter((s) => s !== id) : [...user.services, id];
    update.mutate({ services: next }, { onError: (err) => toast(errorMessage(err), "error") });
  };

  return (
    <section className="panel me__block" aria-labelledby="svc-title">
      <h2 id="svc-title" className="section-title">
        My streaming services
      </h2>
      <p className="hint">We'll flag pool picks you can watch right now and filter suggestions to your stuff.</p>
      {providers.isLoading ? (
        <div className="skeleton" style={{ height: 160 }} />
      ) : (
        <ul className="services">
          {shown.map((p) => {
            const on = mine.has(p.id);
            return (
              <li key={p.id}>
                <button className="service" aria-pressed={on} onClick={() => toggle(p.id)} title={p.name}>
                  {p.logoPath ? <img src={tmdbImage(p.logoPath, "w92")!} alt="" loading="lazy" /> : null}
                  <span className="service__name">{p.name}</span>
                  {on ? (
                    <span className="service__on" aria-hidden="true">
                      <Check size={14} strokeWidth={3.5} />
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > 18 ? (
        <button className="btn btn--quiet btn--sm" onClick={() => setShowAll((s) => !s)}>
          {showAll ? "Show fewer" : `Show all ${list.length}`}
        </button>
      ) : null}
      <JustWatch />
    </section>
  );
}

function SaveHistory() {
  const user = useMe().data!;
  const emailSignIn = useEmailSignIn();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<{ devLink?: string } | null>(null);
  const send = useMutation({ mutationFn: api.emailSignIn });
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      qc.setQueryData(meKey, null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      navigate("/");
    },
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = EmailSignInBody.safeParse({ email });
    if (!parsed.success) return setErr(parsed.error.issues[0]?.message ?? "Enter a valid email");
    setErr(null);
    try {
      setSent(await send.mutateAsync(parsed.data));
    } catch (e2) {
      setErr(errorMessage(e2));
    }
  };

  return (
    <section className="panel me__block" aria-labelledby="save-title">
      {user.isGuest && !emailSignIn ? (
        <>
          <h2 id="save-title" className="section-title">
            Playing as a guest
          </h2>
          <p className="hint">Your sessions, stats and watched list are saved in this browser.</p>
        </>
      ) : user.isGuest ? (
        <>
          <h2 id="save-title" className="section-title">
            Keep your history
          </h2>
          <p className="hint">
            Guest stuff lives on this device. Add an email and we'll send a magic link, so your sessions, stats and watched list follow you
            anywhere. No password.
          </p>
          {sent ? (
            <div className="callout">
              <p>
                <strong>Check your inbox.</strong> Tap the link in the email to finish.
              </p>
              {sent.devLink ? (
                <p className="hint">
                  Dev mode: <a href={sent.devLink}>open the magic link</a>
                </p>
              ) : null}
            </div>
          ) : (
            <form className="me__row" onSubmit={submit}>
              <label className="field" style={{ flex: 1 }}>
                <span className="sr-only">Email</span>
                <input
                  className="input"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </label>
              <button className="btn btn--primary" disabled={send.isPending}>
                <Mail aria-hidden="true" /> Send link
              </button>
            </form>
          )}
          {err ? <p className="field-error">{err}</p> : null}
        </>
      ) : (
        <>
          <h2 id="save-title" className="section-title">
            Account
          </h2>
          <p className="hint">Signed in as {user.email}. Your history syncs across devices.</p>
        </>
      )}
      <button className="btn btn--quiet btn--sm" onClick={() => logout.mutate()}>
        <LogOut aria-hidden="true" /> Sign out{user.isGuest ? " (you'll lose guest history)" : ""}
      </button>
    </section>
  );
}

function Stats() {
  const stats = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const s = stats.data?.stats;
  if (!s) return <div className="skeleton" style={{ height: 160 }} />;
  const topGenre = s.topGenres[0];
  const maxG = Math.max(1, ...s.topGenres.map((g) => g.count));
  return (
    <section className="stats" aria-label="Your stats">
      <div className="stats__facts">
        <p>
          <span className="display stats__n">{s.roomsPlayed}</span> {s.roomsPlayed === 1 ? "room" : "rooms"} played
        </p>
        <p>
          <span className="display stats__n">{s.picksThatWon}</span> of your picks won
        </p>
        <p>
          <span className="display stats__n">{s.winnersWatched}</span> {s.winnersWatched === 1 ? "winner" : "winners"} actually watched
        </p>
      </div>
      {s.topGenres.length ? (
        <div className="panel me__block">
          <h3 className="display">Your vibe{topGenre ? `: ${topGenre.name}` : ""}</h3>
          <ul className="bars">
            {s.topGenres.slice(0, 5).map((g) => (
              <li key={g.name}>
                <span className="bars__label">{g.name}</span>
                <span className="bars__track">
                  <span className="bars__fill" style={{ width: `${(g.count / maxG) * 100}%` }} />
                </span>
                <span className="bars__n">{g.count}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {s.crew.length ? (
        <div className="panel me__block">
          <h3 className="display">Usual crew</h3>
          <ul className="crew__list">
            {s.crew.slice(0, 8).map((c) => (
              <li key={c.name} className="crew__member">
                <Avatar member={{ userId: c.name, name: c.name }} />
                <span className="crew__name">{c.name}</span>
                <span className="hint">×{c.count}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Watched() {
  const qc = useQueryClient();
  const watched = useQuery({ queryKey: ["watched"], queryFn: api.watched });
  const remove = useMutation({
    mutationFn: api.unmarkWatched,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["watched"] }),
    onError: (err) => toast(errorMessage(err), "error"),
  });
  const list = watched.data?.movies ?? [];
  return (
    <section aria-labelledby="watched-title">
      <div className="row-head">
        <h2 id="watched-title" className="section-title">
          Watched
        </h2>
        <span className="hint">{plural(list.length, "movie")}</span>
      </div>
      {watched.isLoading ? (
        <div className="skeleton" style={{ height: 200 }} />
      ) : list.length === 0 ? (
        <p className="hint">Nothing yet. Hit “We watched it” after a pick and it lands here.</p>
      ) : (
        <ul className="poster-rail">
          {list.map((m) => (
            <li key={m.tmdbId}>
              <Poster movie={m} size="w185" />
              <p className="poster-rail__title">{m.title}</p>
              <button className="btn btn--quiet btn--sm" onClick={() => remove.mutate(m.tmdbId)} aria-label={`Unmark ${m.title}`}>
                <Trash2 aria-hidden="true" /> Unmark
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function History() {
  const history = useQuery({ queryKey: ["history"], queryFn: api.history });
  const rooms = history.data?.rooms ?? [];
  const [crew, setCrew] = useState<string>("all");
  const groups = useMemo(() => {
    const m = new Map<string, { id: string; label: string; n: number }>();
    for (const r of rooms) {
      const g = m.get(r.groupId);
      if (g) g.n++;
      else m.set(r.groupId, { id: r.groupId, label: r.name.replace(/, Round \d+$/, ""), n: 1 });
    }
    return [...m.values()].filter((g) => g.n > 1);
  }, [rooms]);
  const shown = crew === "all" ? rooms : rooms.filter((r) => r.groupId === crew);
  return (
    <section aria-labelledby="hist-title">
      <div className="row-head">
        <h2 id="hist-title" className="section-title">
          Past picks
        </h2>
        {groups.length ? (
          <select className="select select--sm" value={crew} onChange={(e) => setCrew(e.target.value)} aria-label="Filter by crew">
            <option value="all">Every crew</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label} ({g.n})
              </option>
            ))}
          </select>
        ) : null}
      </div>
      {history.isLoading ? (
        <div className="skeleton" style={{ height: 240 }} />
      ) : shown.length === 0 ? (
        <Empty title="No picks yet">
          <p>Finish a room and the winner shows up here.</p>
          <Link to="/" className="btn btn--primary">
            Start a room
          </Link>
        </Empty>
      ) : (
        <HistoryList rooms={shown} />
      )}
    </section>
  );
}

export function MePage() {
  const me = useMe();
  const navigate = useNavigate();
  useEffect(() => {
    if (me.isSuccess && !me.data) navigate("/", { replace: true });
  }, [me.isSuccess, me.data, navigate]);
  if (!me.data) return <div className="page skeleton" style={{ height: 420 }} />;
  return (
    <div className="page me">
      <div className="me__side">
        <Profile />
        <Services />
        <SaveHistory />
      </div>
      <div className="me__main">
        <Stats />
        <History />
        <Watched />
      </div>
    </div>
  );
}
