import type { NormalizedMatchup, PlayerLine, SleeperApiResponse, TeamView } from "./types";

const BASE = "https://api.sleeper.app/v1";

type SleeperUser = { user_id: string; username: string; display_name?: string };
type SleeperState = {
  week?: number;
  display_week?: number;
  season?: string;
  league_season?: string;
  season_type?: string;
};
type SleeperLeague = {
  league_id: string;
  name: string;
  status: string;
  season: string;
  roster_positions?: string[];
};
type SleeperRoster = {
  roster_id: number;
  owner_id?: string | null;
  co_owners?: string[] | null;
  players?: string[] | null;
  starters?: string[] | null;
  settings?: { wins?: number; losses?: number; ties?: number };
};
type SleeperLeagueUser = {
  user_id: string;
  display_name?: string;
  username?: string;
  metadata?: { team_name?: string } | null;
};
type SleeperMatchup = {
  roster_id: number;
  matchup_id: number | null;
  points?: number;
  starters?: string[] | null;
  starters_points?: number[] | null;
  players?: string[] | null;
  players_points?: Record<string, number> | null;
};
type SleeperPlayer = {
  first_name?: string;
  last_name?: string;
  full_name?: string;
  position?: string;
  team?: string | null;
};

type PlayerMap = Record<string, SleeperPlayer>;

async function sleeperFetch<T>(path: string, init?: RequestInit & { next?: { revalidate?: number } }): Promise<T> {
  const response = await fetch(`${BASE}${path}`, init);
  if (!response.ok) throw new Error(`Sleeper request failed (${response.status})`);
  return response.json() as Promise<T>;
}

function getRecord(roster: SleeperRoster) {
  const s = roster.settings ?? {};
  const ties = s.ties ?? 0;
  return `${s.wins ?? 0}-${s.losses ?? 0}${ties ? `-${ties}` : ""}`;
}

function teamIdentity(roster: SleeperRoster, users: SleeperLeagueUser[]) {
  const owner = users.find((u) => u.user_id === roster.owner_id);
  return {
    teamName: owner?.metadata?.team_name || owner?.display_name || owner?.username || `Roster ${roster.roster_id}`,
    ownerName: owner?.display_name || owner?.username || "Unknown manager",
  };
}

function makePlayerLine(
  playerId: string,
  slot: string,
  playerMap: PlayerMap,
  pointsMap: Record<string, number>,
  isStarter: boolean,
): PlayerLine {
  const p = playerMap[playerId];
  const fallbackName = /^[A-Z]{2,3}$/.test(playerId) ? `${playerId} D/ST` : playerId;
  const name = p?.full_name || [p?.first_name, p?.last_name].filter(Boolean).join(" ") || fallbackName;
  return {
    playerId,
    slot,
    name,
    position: p?.position || (/^[A-Z]{2,3}$/.test(playerId) ? "DEF" : slot),
    nflTeam: p?.team ?? (/^[A-Z]{2,3}$/.test(playerId) ? playerId : null),
    points: Number(pointsMap[playerId] ?? 0),
    isStarter,
  };
}

function normalizeTeam(
  roster: SleeperRoster,
  matchup: SleeperMatchup,
  users: SleeperLeagueUser[],
  playerMap: PlayerMap,
  rosterPositions: string[],
): TeamView {
  const starters = matchup.starters ?? roster.starters ?? [];
  const allPlayers = matchup.players ?? roster.players ?? [];
  const pointsMap = matchup.players_points ?? {};
  const identity = teamIdentity(roster, users);

  const starterLines = starters.map((playerId, index) =>
    makePlayerLine(playerId, rosterPositions[index] || "START", playerMap, pointsMap, true),
  );
  const starterSet = new Set(starters);
  const benchLines = allPlayers
    .filter((id) => !starterSet.has(id))
    .map((playerId) => makePlayerLine(playerId, "BN", playerMap, pointsMap, false));

  return {
    rosterId: roster.roster_id,
    ...identity,
    points: Number(matchup.points ?? starterLines.reduce((sum, p) => sum + p.points, 0)),
    projected: null,
    record: getRecord(roster),
    starters: starterLines,
    bench: benchLines,
  };
}

export async function getSleeperDashboard(params: {
  username: string;
  leagueId?: string;
  week?: number;
}): Promise<SleeperApiResponse> {
  const user = await sleeperFetch<SleeperUser>(`/user/${encodeURIComponent(params.username)}`, { cache: "no-store" });
  if (!user?.user_id) throw new Error("Sleeper user not found");

  const state = await sleeperFetch<SleeperState>("/state/nfl", { cache: "no-store" });
  const season = state.league_season || state.season || String(new Date().getFullYear());
  // Sleeper's NFL state follows the real NFL calendar. During preseason,
  // state.week/display_week can reflect the preseason week (for example Week 3),
  // which is not the fantasy league matchup week we want. Default fantasy
  // matchup viewing to Week 1 until the NFL regular season begins.
  const isPreseason = state.season_type === "pre";
  const automaticWeek = isPreseason ? 1 : (state.display_week || state.week || 1);
  const currentWeek = params.week || automaticWeek;

  const leagues = await sleeperFetch<SleeperLeague[]>(`/user/${user.user_id}/leagues/nfl/${season}`, { cache: "no-store" });
  const options = leagues.map((l) => ({ leagueId: l.league_id, name: l.name, status: l.status }));
  const chosen = params.leagueId
    ? leagues.find((l) => l.league_id === params.leagueId)
    : leagues.find((l) => l.status === "in_season") || leagues[0];

  if (!chosen) {
    return { username: user.username, userId: user.user_id, week: currentWeek, season, leagues: options, matchup: null };
  }

  const [rosters, leagueUsers, matchups, playerMap] = await Promise.all([
    sleeperFetch<SleeperRoster[]>(`/league/${chosen.league_id}/rosters`, { cache: "no-store" }),
    sleeperFetch<SleeperLeagueUser[]>(`/league/${chosen.league_id}/users`, { cache: "no-store" }),
    sleeperFetch<SleeperMatchup[]>(`/league/${chosen.league_id}/matchups/${currentWeek}`, { cache: "no-store" }),
    sleeperFetch<PlayerMap>("/players/nfl", { next: { revalidate: 86400 } }),
  ]);

  const myRoster = rosters.find(
    (r) => r.owner_id === user.user_id || Boolean(r.co_owners?.includes(user.user_id)),
  );
  if (!myRoster) throw new Error("Could not match this Sleeper user to a roster in the selected league");

  const myMatchup = matchups.find((m) => m.roster_id === myRoster.roster_id);
  if (!myMatchup) throw new Error(`No matchup data found for Week ${currentWeek}`);

  const opponentMatchup = myMatchup.matchup_id == null
    ? undefined
    : matchups.find((m) => m.matchup_id === myMatchup.matchup_id && m.roster_id !== myRoster.roster_id);
  const opponentRoster = opponentMatchup
    ? rosters.find((r) => r.roster_id === opponentMatchup.roster_id)
    : undefined;

  const rosterPositions = chosen.roster_positions ?? [];
  const normalized: NormalizedMatchup = {
    provider: "sleeper",
    leagueId: chosen.league_id,
    leagueName: chosen.name,
    season: chosen.season || season,
    week: currentWeek,
    updatedAt: new Date().toISOString(),
    me: normalizeTeam(myRoster, myMatchup, leagueUsers, playerMap, rosterPositions),
    opponent: opponentRoster && opponentMatchup
      ? normalizeTeam(opponentRoster, opponentMatchup, leagueUsers, playerMap, rosterPositions)
      : null,
  };

  return {
    username: user.username,
    userId: user.user_id,
    week: currentWeek,
    season,
    leagues: options,
    matchup: normalized,
  };
}
