import { DisplayNameSchema, RoomCodeSchema } from "@pickflix/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Popcorn, Ticket } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Poster } from "../components/bits";
import { Marquee } from "../components/Marquee";
import { toast } from "../components/Toasts";
import { api, errorMessage } from "../lib/api";
import { useGuestSignIn, useMe } from "../lib/session";

const STEPS = [
  { title: "Pool it", body: "Everyone throws in picks. Search anything or steal from suggestions." },
  { title: "Swipe it", body: "Big pool? Quick yes/no round to cut it down to a shortlist." },
  { title: "Rank it", body: "Everyone ranks their top few. Fair math, zero arguing." },
  { title: "Reveal it", body: "The sign spells out the winner. Hit play. Done." },
];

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
      <section className="home__hero">
        <div className="home__sign">
          <Marquee size="xl" label="Now picking" text="What are we watching" sub="Settled in two minutes. No arguing." />
          <p className="home__lede">
            Start a room, send the link, everyone pools their picks, ranks them, and the sign spells out the winner. Couch,
            group chat, wherever.
          </p>
        </div>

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
              <span>What should the crew call you?</span>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Maya"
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
            <Popcorn aria-hidden="true" />
            {busy === "create" ? "Setting up…" : "Start a room"}
          </button>

          <div className="home__or" aria-hidden="true">
            <hr className="tear" />
            <span>got a code?</span>
            <hr className="tear" />
          </div>

          <form className="home__join" onSubmit={onJoin}>
            <label className="sr-only" htmlFor="code">
              Room code
            </label>
            <input
              id="code"
              className="input input--code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              placeholder="K7QX2M"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              inputMode="text"
              aria-invalid={!!codeError}
            />
            <button className="btn btn--butter btn--lg" disabled={busy !== null || code.length === 0}>
              <Ticket aria-hidden="true" />
              {busy === "join" ? "Joining…" : "Join"}
            </button>
          </form>
          {codeError ? <p className="field-error">{codeError}</p> : null}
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
        <h2 id="steps-title" className="section-title">
          How it goes
        </h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="step">
              <span className={`sticker step__n tilt-${i % 4} candy-${["butter", "mint", "bubblegum", "soda"][i]}`}>
                {i + 1}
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
