import { funRoomName, RoomNameSchema } from "@pickflix/shared";
import { Check, Crown, Dices, LogOut, Pencil, Share2, UserMinus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Avatar } from "../components/bits";
import { Marquee } from "../components/Marquee";
import { toast } from "../components/Toasts";
import { api } from "../lib/api";
import { plural } from "../lib/format";
import { ReactionDock } from "./bits";
import { useRoom } from "./context";

const PHASE_LABEL = {
  lobby: "Room code · Lobby",
  swiping: "Room code · Swipe",
  voting: "Room code · Vote",
  done: "Room code · Results",
} as const;

export function RoomName({ as: Title = "h1" }: { as?: "h1" | "p" }) {
  const { room, isHost, act, code } = useRoom();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(room.settings.name);
  const [error, setError] = useState<string | null>(null);
  const host = room.members.find((m) => m.isHost);

  const save = async (name: string) => {
    const parsed = RoomNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Name it something");
    setError(null);
    if (await act(() => api.updateSettings(code, { name: parsed.data }))) setEditing(false);
  };

  if (editing) {
    const onSubmit = (e: FormEvent) => {
      e.preventDefault();
      void save(draft);
    };
    return (
      <form className="roomname roomname--edit" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="room-name">
          Room name
        </label>
        <input
          id="room-name"
          className="input roomname__input"
          value={draft}
          maxLength={60}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
        />
        <button className="icon-btn" aria-label="Save name">
          <Check />
        </button>
        <button type="button" className="icon-btn" aria-label="Cancel" onClick={() => setEditing(false)}>
          <X />
        </button>
        {error ? <p className="field-error">{error}</p> : null}
      </form>
    );
  }

  return (
    <div className="roomname">
      <Title className="roomname__title display">{room.settings.name}</Title>
      {isHost ? (
        <span className="roomname__tools">
          <button
            className="btn btn--ghost btn--sm"
            onClick={() => void save(funRoomName(host?.name ?? "Somebody"))}
            title="Roll a new name"
          >
            <Dices size={16} aria-hidden="true" /> New name
          </button>
          <button
            className="icon-btn"
            aria-label="Edit room name"
            onClick={() => {
              setDraft(room.settings.name);
              setEditing(true);
            }}
          >
            <Pencil />
          </button>
        </span>
      ) : null}
    </div>
  );
}

export function ShareButton({ className = "btn btn--ghost btn--sm" }: { className?: string }) {
  const { room } = useRoom();
  const url = `${location.origin}/r/${room.code}`;
  const share = async () => {
    const text = `Join "${room.settings.name}" on PickFlix, code ${room.code}`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: "PickFlix", text, url });
        return;
      } catch {
        /* cancelled: fall through to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Invite link copied. Paste it in the group chat!");
    } catch {
      toast(url);
    }
  };
  return (
    <button className={className} onClick={share}>
      <Share2 aria-hidden="true" /> Invite
    </button>
  );
}

export function Crew() {
  const { room, isHost, act, code } = useRoom();
  const online = room.members.filter((m) => m.online).length;
  return (
    <section className="crew" aria-label="Crew">
      <p className="hint">
        {plural(room.members.length, "person", "people")} in · {online} here now
      </p>
      <ul className="crew__list">
        {room.members.map((m) => (
          <li key={m.userId} className="crew__member" data-online={m.online}>
            <Avatar member={m} />
            <span className="crew__name">
              {m.userId === room.me.userId ? `${m.name} (you)` : m.name}
              {m.isHost ? <Crown size={14} aria-label="host" className="crew__crown" /> : null}
            </span>
            {!m.online ? <span className="sr-only">(away)</span> : null}
            {isHost && !m.isHost ? (
              <button
                className="crew__kick"
                aria-label={`Remove ${m.name} from the room`}
                onClick={() => {
                  if (confirm(`Remove ${m.name} from the room?`)) void act(() => api.kick(code, m.userId));
                }}
              >
                <UserMinus size={14} />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LeaveButton() {
  const { isHost, act, code } = useRoom();
  const navigate = useNavigate();
  if (isHost) return null;
  return (
    <button
      className="btn btn--quiet btn--sm"
      onClick={async () => {
        if (!confirm("Leave this room?")) return;
        if (await act(() => api.leave(code))) navigate("/");
      }}
    >
      <LogOut aria-hidden="true" /> Leave
    </button>
  );
}

export function RoomHeader({ compact = false, children }: { compact?: boolean; children?: React.ReactNode }) {
  const { room } = useRoom();
  return (
    <header className={`roomhead ${compact ? "roomhead--compact" : ""}`}>
      <Marquee
        size={compact ? "sm" : "md"}
        label={PHASE_LABEL[room.status]}
        text={room.code}
        ariaLabel={`Room code ${room.code.split("").join(" ")}`}
        sub={
          compact
            ? undefined
            : `${plural(room.pool.length, "movie")} in the pool · ${
                room.settings.votingMethod === "borda" ? "ranked points" : "instant runoff"
              }`
        }
        className="roomhead__sign"
      />
      <div className="roomhead__info">
        <RoomName />
        <div className="roomhead__actions">
          {room.status === "lobby" ? <ShareButton /> : null}
          <LeaveButton />
          {children}
          {room.status !== "lobby" ? <ReactionDock inline /> : null}
        </div>
        {!compact ? <Crew /> : null}
      </div>
    </header>
  );
}
