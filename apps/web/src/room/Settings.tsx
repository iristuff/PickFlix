import type { RoomSettings, UpdateSettingsBody } from "@pickflix/shared";
import { api } from "../lib/api";
import { useRoom } from "./context";

const TIMERS = [
  { label: "No timer", value: null },
  { label: "1 min", value: 60 },
  { label: "2 min", value: 120 },
  { label: "3 min", value: 180 },
  { label: "5 min", value: 300 },
] as const;

const REGIONS = ["US", "GB", "CA", "AU", "IE", "NZ", "DE", "FR", "ES", "IT", "NL", "SE", "BR", "MX", "IN", "JP", "KR", "VN"];

/**
 * How the vote works. `ranks` is how many picks this ballot has (fewer than `maxRanks` when the
 * shortlist is short); points still count down from `maxRanks`, as the server scores them.
 */
export function methodBlurb(s: Pick<RoomSettings, "votingMethod" | "maxRanks">, ranks = s.maxRanks): string {
  const top = ranks === 1 ? "Pick your favorite." : `Rank your top ${ranks}.`;
  if (s.votingMethod === "borda") {
    const pts = Array.from({ length: ranks }, (_, i) => s.maxRanks - i);
    return `${top} ${pts
      .map((p, i) => `${["1st", "2nd", "3rd", "4th", "5th"][i]} = ${p} pt${p === 1 ? "" : "s"}`)
      .join(", ")}. Most points wins.`;
  }
  return `${top} The movie with the fewest 1st picks drops out and those votes move to each person's next pick, until one has a majority.`;
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <div className="setting__text">
        <span className="setting__label">{label}</span>
        {hint ? <span className="hint">{hint}</span> : null}
      </div>
      <div className="setting__control">{children}</div>
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span className="switch">
      <input type="checkbox" role="switch" checked={checked} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
      <span />
    </span>
  );
}

function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <span className="stepper" role="group" aria-label={label}>
      <button className="icon-btn" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label}`}>
        −
      </button>
      <output aria-live="polite">{value}</output>
      <button className="icon-btn" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label}`}>
        +
      </button>
    </span>
  );
}

export function Settings() {
  const { room, act, code } = useRoom();
  const s = room.settings;
  const set = (patch: UpdateSettingsBody) => void act(() => api.updateSettings(code, patch));

  return (
    <div className="settings panel">
      <h2 className="section-title">House rules</h2>

      <Row label="Voting style" hint={methodBlurb(s)}>
        <span className="segmented" role="group" aria-label="Voting style">
          <button aria-pressed={s.votingMethod === "borda"} onClick={() => set({ votingMethod: "borda" })}>
            Points
          </button>
          <button aria-pressed={s.votingMethod === "runoff"} onClick={() => set({ votingMethod: "runoff" })}>
            Runoff
          </button>
        </span>
      </Row>
      <Row label="Picks to rank">
        <Stepper label="ranks" value={s.maxRanks} min={1} max={5} onChange={(v) => set({ maxRanks: v })} />
      </Row>
      <hr className="tear" />
      <Row label="Swipe round first" hint="Quick yes/no to shortlist a big pool.">
        <Switch label="Swipe round first" checked={s.swipeRound} onChange={(v) => set({ swipeRound: v })} />
      </Row>
      {s.swipeRound ? (
        <Row label="Shortlist size" hint={`Only kicks in when the pool has more than ${s.shortlistSize}.`}>
          <Stepper label="shortlist" value={s.shortlistSize} min={2} max={12} onChange={(v) => set({ shortlistSize: v })} />
        </Row>
      ) : null}
      <hr className="tear" />
      <Row label="Voting timer">
        <select
          className="select select--sm"
          aria-label="Voting timer"
          value={s.voteTimerSec ?? ""}
          onChange={(e) => set({ voteTimerSec: e.target.value ? Number(e.target.value) : null })}
        >
          {TIMERS.map((t) => (
            <option key={t.label} value={t.value ?? ""}>
              {t.label}
            </option>
          ))}
        </select>
      </Row>
      {s.swipeRound ? (
        <Row label="Swipe timer">
          <select
            className="select select--sm"
            aria-label="Swipe timer"
            value={s.swipeTimerSec ?? ""}
            onChange={(e) => set({ swipeTimerSec: e.target.value ? Number(e.target.value) : null })}
          >
            {TIMERS.map((t) => (
              <option key={t.label} value={t.value ?? ""}>
                {t.label}
              </option>
            ))}
          </select>
        </Row>
      ) : null}
      <Row label="Picks per person">
        <select
          className="select select--sm"
          aria-label="Picks per person"
          value={s.maxPicksPerMember ?? ""}
          onChange={(e) => set({ maxPicksPerMember: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">Unlimited</option>
          {[1, 2, 3, 4, 5, 8].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </Row>
      <hr className="tear" />
      <Row label="Hide stuff we've seen" hint="From suggestions, if anyone marked it watched.">
        <Switch label="Hide watched" checked={s.hideWatched} onChange={(v) => set({ hideWatched: v })} />
      </Row>
      <Row label="Streaming region">
        <select
          className="select select--sm"
          aria-label="Streaming region"
          value={s.region}
          onChange={(e) => set({ region: e.target.value })}
        >
          {(REGIONS.includes(s.region) ? REGIONS : [s.region, ...REGIONS]).map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </Row>
    </div>
  );
}

export function SettingsSummary() {
  const { room } = useRoom();
  const s = room.settings;
  const host = room.members.find((m) => m.isHost);
  return (
    <div className="settings panel">
      <h2 className="section-title">House rules</h2>
      <p className="hint">Set by {host?.name ?? "the host"}.</p>
      <dl className="rules">
        <div>
          <dt>Voting</dt>
          <dd>{methodBlurb(s)}</dd>
        </div>
        {s.swipeRound ? (
          <div>
            <dt>Swipe round</dt>
            <dd>If the pool is over {s.shortlistSize}, a quick yes/no round picks the shortlist.</dd>
          </div>
        ) : null}
        {s.voteTimerSec ? (
          <div>
            <dt>Timer</dt>
            <dd>{Math.round(s.voteTimerSec / 60)} min to vote</dd>
          </div>
        ) : null}
        {s.maxPicksPerMember ? (
          <div>
            <dt>Picks</dt>
            <dd>Up to {s.maxPicksPerMember} each</dd>
          </div>
        ) : null}
        <div>
          <dt>Region</dt>
          <dd>{s.region}</dd>
        </div>
      </dl>
    </div>
  );
}
