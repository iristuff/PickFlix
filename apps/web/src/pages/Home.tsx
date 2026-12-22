import { DisplayNameSchema, RoomCodeSchema } from "@pickflix/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Poster } from "../components/bits";
import { Marquee } from "../components/Marquee";
import { toast } from "../components/Toasts";
import { api, errorMessage } from "../lib/api";
import { useGuestSignIn, useMe } from "../lib/session";

const STEPS = [
  { title: "Add your picks", body: "Search for a film or grab a suggestion. The whole crew can add." },
  { title: "Swipe if needed", body: "A quick yes or no trims a big pool down to a shortlist." },
  { title: "Rank favorites", body: "Everyone ranks their top picks, in order." },
  { title: "Reveal the winner", body: "See what won and where to watch it." },
];

function HomeMarquee() {
  const frame = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? false));
    const updateVisibility = () => setPageVisible(!document.hidden);
    observer.observe(node);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  return (
    <div className="home__sign">
      <div ref={frame}>
        <Marquee size="xl" headingId="home-title" text={["What are we", "watching?"]} lightsMoving={inView && pageVisible && !paused} />
      </div>
      <div className="home__sign-caption">
        <p className="home__lede">Get the crew together, rank your picks, and see what wins.</p>
        <button type="button" className="home__light-toggle" onClick={() => setPaused((value) => !value)}>
          {paused ? <Play aria-hidden="true" size={14} /> : <Pause aria-hidden="true" size={14} />}
          {paused ? "Resume lights" : "Pause lights"}
        </button>
      </div>
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const me = useMe();
  const user = me.data ?? null;
  const signIn = useGuestSignIn();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"create" | "join" | null>(null);

  const history = useQuery({ queryKey: ["history"], queryFn: api.history, enabled: !!user });

  useEffect(() => {
    if (params.get("signedIn")) toast("You're signed in. Your history is saved.");
    const authError = params.get("authError");
    if (authError)
      toast(
        authError === "expired" ? "That sign-in link expired. Grab a fresh one from your profile." : "That sign-in link didn't work.",
        "error",
      );
    if (params.get("signedIn") || authError) setParams({}, { replace: true });
  }, [params, setParams]);

  async function ensureUser(): Promise<boolean> {
    if (user) return true;
    const parsed = DisplayNameSchema.safeParse(name);
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? "Pick a name");
      return false;
    }
    setNameError(null);
    try {
      await signIn.mutateAsync(parsed.data);
      return true;
    } catch (err) {
      setNameError(errorMessage(err));
      return false;
    }
  }

  async function onCreate() {
    setBusy("create");
    try {
      if (!(await ensureUser())) return;
      const { room } = await api.createRoom({});
      navigate(`/r/${room.code}`);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(null);
    }
  }

  async function onJoin(e: FormEvent) {
    e.preventDefault();
    const parsed = RoomCodeSchema.safeParse(code);
    if (!parsed.success) {
      setCodeError(parsed.error.issues[0]?.message ?? "Check the code");
      return;
    }
    setCodeError(null);
    setBusy("join");
    try {
      if (!(await ensureUser())) return;
      navigate(`/r/${parsed.data}`);
    } finally {
      setBusy(null);
    }
  }

  const recent = (history.data?.rooms ?? []).filter((r) => r.winner).slice(0, 6);

  return (
    <div className="page home">
      <section className="home__hero" aria-labelledby="home-title">
        <HomeMarquee />

        <div className="home__card panel">
          {user ? (
            <p className="home__hello">
              <span className="display">Hey {user.name}!</span>{" "}
              <Link to="/me" className="hint">
                Not you? Change name
              </Link>
            </p>
          ) : (
            <label className="field">
              <span>Your name</span>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Maya"
                maxLength={24}
                autoComplete="nickname"
                aria-invalid={!!nameError}
                aria-describedby={nameError ? "name-err" : undefined}
              />
              {nameError ? (
                <span className="field-error" id="name-err">
                  {nameError}
                </span>
              ) : null}
            </label>
          )}

          <button className="btn btn--primary btn--lg btn--block" onClick={onCreate} disabled={busy !== null}>
            {busy === "create" ? "Setting up…" : "Start a room"}
          </button>

          <form className="home__join" onSubmit={onJoin}>
            <label className="field">
              <span>Room code</span>
              <input
                className="input input--code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
                placeholder="K7QX2M"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                inputMode="text"
                aria-invalid={!!codeError}
                aria-describedby={codeError ? "join-code-error" : undefined}
              />
            </label>
            <button className="btn btn--ghost btn--lg" disabled={busy !== null || code.length === 0}>
              {busy === "join" ? "Joining…" : "Join room"}
            </button>
            {codeError ? <p id="join-code-error" className="field-error" role="alert">{codeError}</p> : null}
          </form>
        </div>
      </section>

      {recent.length > 0 ? (
        <section className="home__recent" aria-labelledby="recent-title">
          <div className="row-head">
            <h2 id="recent-title" className="section-title">
              Recent winners
            </h2>
            <Link to="/me" className="btn btn--quiet btn--sm">
              All history <ArrowRight aria-hidden="true" />
            </Link>
          </div>
          <ul className="poster-rail">
            {recent.map((r) => (
              <li key={r.code}>
                <Poster movie={r.winner!} size="w185" />
                <p className="poster-rail__title">{r.winner!.title}</p>
                <p className="hint">{r.name ?? r.memberNames.join(", ")}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="home__steps" aria-labelledby="steps-title">
        <h2 id="steps-title" className="sr-only">
          How it goes
        </h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="step">
              <span className="step__n" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="display">{s.title}</h3>
              <p className="hint">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
