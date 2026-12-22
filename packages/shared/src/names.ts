/**
 * Host-personalised room names ("Maya's Friday Showdown"). Sessions
 * happen any time of day, so nothing assumes "night".
 * Used by the server for new rooms and by the client's reroll button
 * (which then PATCHes settings.name).
 */
const DAYPART = (d: Date) => {
  const h = d.getHours();
  return h < 12 ? "Morning" : h < 17 ? "Matinee" : "Prime Time";
};
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Template = (host: string, day: string, part: string) => string;

const TEMPLATES: Template[] = [
  (h, d) => `${h}'s ${d} Showdown`,
  (h) => `${h}'s Popcorn Summit`,
  (h) => `${h} Swears It's a Good One`,
  (h) => `${h} Picks Again (Uh Oh)`,
  (h, d) => `${h}'s ${d} Scaries Screening`,
  (h) => `${h}'s Couch Cinema`,
  (h) => `The ${h} Film Festival`,
  (h) => `${h}'s Snack Bar & Grill`,
  (h, _d, p) => `${h}'s ${p} Premiere`,
  (h) => `${h}'s No-Spoilers Zone`,
  (h) => `${h}'s Extra-Butter Edition`,
  (h, d) => `${h}'s ${d} Double Feature`,
  (h) => `Live From ${h}'s Couch`,
  (h) => `${h}'s Director's Cut`,
  (h) => `${h} & the Indecisive Crew`,
];

export function funRoomName(hostName: string, now: Date = new Date(), random: () => number = Math.random): string {
  const host = hostName.trim().split(/\s+/)[0] || "Somebody";
  const t = TEMPLATES[Math.floor(random() * TEMPLATES.length)]!;
  const name = t(host, WEEKDAYS[now.getDay()]!, DAYPART(now));
  return name.length <= 60 ? name : `${host.slice(0, 40)}'s Movie Time`;
}

/** "Maya's Popcorn Summit" -> "Maya's Popcorn Summit, Round 2"; "..., Round 2" -> "..., Round 3". */
export function rematchName(name: string): string {
  const m = name.match(/^(.*), Round (\d+)$/);
  const next = m ? `${m[1]}, Round ${Number(m[2]) + 1}` : `${name}, Round 2`;
  return next.length <= 60 ? next : name;
}
