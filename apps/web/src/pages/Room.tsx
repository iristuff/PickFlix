import { DisplayNameSchema, RoomCodeSchema, type RoomState } from "@pickflix/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ticket } from "lucide-react";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Empty, Reel } from "../components/bits";
import { curtain } from "../components/Curtain";
import { Marquee } from "../components/Marquee";
import { toast } from "../components/Toasts";
import { api, ApiError, errorMessage } from "../lib/api";
import { meKey, useGuestSignIn, useMe } from "../lib/session";
import { clearCreatedRoom, getCreatedRoom, whenIdle } from "../lib/routes";
import { useRoomSocket } from "../lib/useRoomSocket";
import { ReactionDock, ReactionLayer } from "../room/bits";
import { RoomProvider } from "../room/context";
import { Lobby } from "../room/Lobby";
import { MovieSheet } from "../room/MovieSheet";

// Later phases load on demand; the lobby ships with the room page.
const Swipe = lazy(() => import("../room/Swipe").then((m) => ({ default: m.Swipe })));
const Vote = lazy(() => import("../room/Vote").then((m) => ({ default: m.Vote })));
const Reveal = lazy(() => import("../room/Reveal").then((m) => ({ default: m.Reveal })));
/** Warm the next phases while people sit in the lobby. */
function prefetchPhases() {
  void import("../room/Swipe");
  void import("../room/Vote");
  void import("../room/Reveal");
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="page gate">{children}</div>;
}

function Loading({ text = "Threading the projector…" }: { text?: string }) {
  return (
    <Centered>
      <div className="gate__loading" role="status">
        <Reel className="gate__reel" />
        <p className="hint">{text}</p>
      </div>
    </Centered>
  );
}

function Dead({ title, body }: { title: string; body: string }) {
  return (
    <Centered>
      <Empty title={title}>
        <p>{body}</p>
        <Link to="/" className="btn btn--primary">
          Start or join another room
        </Link>
      </Empty>
    </Centered>
  );
}

/** Pre-join: pick a name if needed, peek at the room, join. */
function JoinGate({ code, onJoined }: { code: string; onJoined: () => void }) {
  const me = useMe();
  const user = me.data ?? null;
  const signIn = useGuestSignIn();
  const preview = useQuery({ queryKey: ["preview", code], queryFn: () => api.preview(code), retry: false });
  const [name, setName] = useState(user?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [autoTried, setAutoTried] = useState(false);

  useEffect(() => {
    if (user && !name) setName(user.name);
  }, [user, name]);

  const join = useCallback(
    async (displayName?: string) => {
      setBusy(true);
      setError(null);
      try {
        if (!user) {
          const parsed = DisplayNameSchema.safeParse(displayName ?? "");
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? "Pick a name");
            return;
          }
          await signIn.mutateAsync(parsed.data);
        }
        const body = displayName && user && displayName.trim() !== user.name ? { name: displayName.trim() } : {};
        await api.join(code, body);
        onJoined();
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) setError("Someone in this room already has that name. Try another?");
        else setError(errorMessage(err));
      } finally {
        setBusy(false);
      }
    },
    [user, signIn, code, onJoined],
  );

  // Already a member (refresh / came back): rejoin silently.
  useEffect(() => {
    if (!autoTried && user && preview.data?.room.isMember) {
      setAutoTried(true);
      void join();
    }
  }, [autoTried, user, preview.data, join]);

  if (me.isLoading || preview.isLoading) return <Loading />;
  if (preview.isError) {
    const err = preview.error;
    if (err instanceof ApiError && err.status === 404)
      return <Dead title="No room with that code" body={`Double-check ${code}. Codes are 6 letters & numbers.`} />;
    return <Dead title="Couldn't load the room" body={errorMessage(err)} />;
  }
  const p = preview.data!.room;
  if (p.isMember && user) return <Loading text="Getting your seat back…" />;
  if (!p.canJoin)
    return <Dead title="This one already started" body={`${p.hostName}'s room is past the lobby, so the doors are shut. Ask for a rematch link!`} />;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void join(name);
  };

  return (
    <Centered>
      <div className="gate__card">
        <Marquee size="md" label={`${p.hostName}'s room`} text={code} sub={`${p.memberCount} in the lobby`} />
        <form className="gate__form panel" onSubmit={onSubmit}>
          <h1 className="section-title">You're invited!</h1>
          <label className="field">
            <span>{user ? "Your name in this room" : "What should the crew call you?"}</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              placeholder="e.g. Sam"
              autoComplete="nickname"
              autoFocus
              aria-invalid={!!error}
            />
          </label>
          {error ? <p className="field-error">{error}</p> : null}
          <button className="btn btn--primary btn--lg btn--block" disabled={busy}>
            <Ticket aria-hidden="true" /> {busy ? "Grabbing a seat…" : "Join the room"}
          </button>
        </form>
      </div>
    </Centered>
  );
}

function LiveRoom({
  code,
  initialRoom,
  onLostMembership,
}: {
  code: string;
  initialRoom?: RoomState;
  onLostMembership: () => void;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [movie, setMovie] = useState<number | null>(null);
  const onRematch = useCallback(
    (next: string) => {
      toast("Rematch! Hopping you into the new room.");
      navigate(`/r/${next}`);
    },
    [navigate],
  );
  const { room, status, reactions, send, applySnapshot, setRoom } = useRoomSocket({ code, enabled: true, onRematch, initialRoom });

  useEffect(() => {
    if (initialRoom) void curtain.open();
  }, [initialRoom]);

  // First paint or a refresh of the creation snapshot while the socket warms up.
  useEffect(() => {
    let live = true;
    api
      .room(code)
      .then((r) => live && setRoom((cur) => (cur === null || cur === initialRoom ? r.room : cur)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [code, initialRoom, setRoom]);

  useEffect(() => {
    if (status === "not-member") onLostMembership();
    if (status === "unauthenticated") void qc.invalidateQueries({ queryKey: meKey });
  }, [status, onLostMembership, qc]);

  // Each phase is a new scene: start it from the top.
  const phase = room?.status;
  useEffect(() => {
    if (phase) window.scrollTo({ top: 0 });
  }, [phase]);

  useEffect(() => {
    if (room) whenIdle(prefetchPhases);
  }, [!!room]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (room) document.title = `${room.settings.name} · PickFlix`;
    return () => {
      document.title = "PickFlix · pick a movie together";
    };
  }, [room]);

  if (status === "kicked") return <Dead title="You got bounced" body="The host removed you from this room. No hard feelings, probably." />;
  if (status === "not-found") return <Dead title="This room is gone" body="It may have expired. Start a fresh one!" />;
  if (status === "unauthenticated") return <Loading text="Checking your ticket…" />;
  if (!room) return <Loading />;

  return (
    <RoomProvider room={room} send={send} applySnapshot={applySnapshot} openMovie={setMovie}>
      <div className={`page room room--${room.status}`}>
        {status === "reconnecting" ? (
          <p className="reconnect" role="status">
            <Reel /> Reconnecting…
          </p>
        ) : null}
        <Suspense fallback={<Loading text="Changing reels…" />}>
          {room.status === "lobby" ? <Lobby /> : null}
          {room.status === "swiping" ? <Swipe /> : null}
          {room.status === "voting" ? <Vote /> : null}
          {room.status === "done" ? <Reveal /> : null}
        </Suspense>
      </div>
      <ReactionLayer reactions={reactions} />
      {room.status === "lobby" ? <ReactionDock /> : null}
      <MovieSheet tmdbId={movie} onClose={() => setMovie(null)} />
    </RoomProvider>
  );
}

export function RoomPage() {
  return (
    <MotionConfig reducedMotion="user">
      <RoomRoute />
    </MotionConfig>
  );
}

function RoomRoute() {
  const params = useParams();
  const parsed = RoomCodeSchema.safeParse(params.code ?? "");
  const code = parsed.success ? parsed.data : null;
  const me = useMe();

  if (!code) return <Dead title="That code looks off" body="Room codes are 6 letters & numbers, like K7QX2M." />;
  if (me.isLoading) return <Loading />;
  return <RoomEntry key={code} code={code} userId={me.data?.id} />;
}

function RoomEntry({ code, userId }: { code: string; userId?: string }) {
  const qc = useQueryClient();
  const [joined, setJoined] = useState<RoomState | true | undefined>(() => getCreatedRoom(code, userId));

  // Consume the handoff only after this route commits (it may suspend on its first render).
  useEffect(() => {
    if (joined && joined !== true) clearCreatedRoom(joined);
  }, [joined]);

  const onJoined = useCallback(() => setJoined(true), []);
  const onLost = useCallback(() => {
    setJoined(undefined);
    void qc.invalidateQueries({ queryKey: ["preview", code] });
  }, [qc, code]);

  if (!joined || !userId || (joined !== true && joined.me.userId !== userId)) {
    return <JoinGate code={code} onJoined={onJoined} />;
  }
  return <LiveRoom code={code} initialRoom={joined === true ? undefined : joined} onLostMembership={onLost} />;
}
