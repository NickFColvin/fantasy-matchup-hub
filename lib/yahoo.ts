import type { NormalizedMatchup, PlayerLine, TeamView, YahooApiResponse, YahooLeagueOption } from "./types";

const YAHOO_AUTH_URL = "https://api.login.yahoo.com/oauth2/request_auth";
const YAHOO_TOKEN_URL = "https://api.login.yahoo.com/oauth2/get_token";
const YAHOO_FANTASY_BASE = "https://fantasysports.yahooapis.com/fantasy/v2";

export type YahooTokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
  xoauth_yahoo_guid?: string;
};

function requiredEnv(name: "YAHOO_CLIENT_ID" | "YAHOO_CLIENT_SECRET" | "YAHOO_REDIRECT_URI") {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}

export function buildYahooAuthorizationUrl(state: string) {
  const url = new URL(YAHOO_AUTH_URL);
  url.searchParams.set("client_id", requiredEnv("YAHOO_CLIENT_ID"));
  url.searchParams.set("redirect_uri", requiredEnv("YAHOO_REDIRECT_URI"));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  url.searchParams.set("language", "en-us");
  return url.toString();
}

async function tokenRequest(body: URLSearchParams): Promise<YahooTokenResponse> {
  const clientId = requiredEnv("YAHOO_CLIENT_ID");
  const clientSecret = requiredEnv("YAHOO_CLIENT_SECRET");
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetch(YAHOO_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    cache: "no-store",
  });

  const text = await response.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = { error_description: text || `Yahoo token request failed (${response.status})` };
  }

  if (!response.ok) {
    const details = data as { error_description?: string; error?: string };
    throw new Error(details.error_description || details.error || `Yahoo token request failed (${response.status})`);
  }
  return data as YahooTokenResponse;
}

export async function exchangeYahooCode(code: string) {
  return tokenRequest(new URLSearchParams({
    grant_type: "authorization_code",
    redirect_uri: requiredEnv("YAHOO_REDIRECT_URI"),
    code,
  }));
}

export async function refreshYahooToken(refreshToken: string) {
  return tokenRequest(new URLSearchParams({
    grant_type: "refresh_token",
    redirect_uri: requiredEnv("YAHOO_REDIRECT_URI"),
    refresh_token: refreshToken,
  }));
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function tag(block: string, name: string): string {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"));
  return match ? decodeXml(match[1].replace(/<[^>]+>/g, "")) : "";
}

function block(blockText: string, name: string): string {
  const match = blockText.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"));
  return match ? match[1] : "";
}

function blocks(xml: string, name: string): string[] {
  return Array.from(xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "gi")), (m) => m[1]);
}

function numberValue(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function yahooFantasyFetch(path: string, accessToken: string) {
  const response = await fetch(`${YAHOO_FANTASY_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    const error = new Error(`Yahoo Fantasy API request failed (${response.status})`) as Error & { status?: number; body?: string };
    error.status = response.status;
    error.body = text;
    throw error;
  }
  return text;
}

type YahooTeamRef = { teamKey: string; teamName: string; leagueKey: string };

function parseUserTeams(xml: string): YahooTeamRef[] {
  const seen = new Set<string>();
  const teams: YahooTeamRef[] = [];
  for (const teamXml of blocks(xml, "team")) {
    const teamKey = tag(teamXml, "team_key");
    const teamName = tag(teamXml, "name");
    const leagueMatch = teamKey.match(/^(.+\.l\.\d+)\.t\.\d+$/);
    if (!teamKey || !leagueMatch || seen.has(teamKey)) continue;
    seen.add(teamKey);
    teams.push({ teamKey, teamName: teamName || "My Yahoo Team", leagueKey: leagueMatch[1] });
  }
  return teams;
}

function parsePlayer(playerXml: string): PlayerLine {
  const playerKey = tag(playerXml, "player_key") || tag(playerXml, "player_id");
  const nameXml = block(playerXml, "name");
  const selected = block(playerXml, "selected_position");
  const slot = tag(selected, "position") || tag(playerXml, "primary_position") || "START";
  const position = tag(playerXml, "display_position") || tag(playerXml, "primary_position") || slot;
  const team = tag(playerXml, "editorial_team_abbr") || null;
  const pointsXml = block(playerXml, "player_points");
  const points = numberValue(tag(pointsXml, "total"));
  const isStarter = !["BN", "IR", "IR+", "NA"].includes(slot.toUpperCase());
  return {
    playerId: playerKey,
    slot,
    name: tag(nameXml, "full") || "Unknown player",
    position,
    nflTeam: team,
    points,
    isStarter,
  };
}

async function fetchRoster(teamKey: string, week: number, accessToken: string) {
  const xml = await yahooFantasyFetch(`/team/${encodeURIComponent(teamKey)}/roster;week=${week}/players;out=stats`, accessToken);
  const players = blocks(xml, "player").map(parsePlayer);
  return {
    starters: players.filter((p) => p.isStarter),
    bench: players.filter((p) => !p.isStarter),
  };
}

function parseScoreTeam(teamXml: string) {
  const pointsBlock = block(teamXml, "team_points");
  const projectedBlock = block(teamXml, "team_projected_points");
  return {
    teamKey: tag(teamXml, "team_key"),
    name: tag(teamXml, "name") || "Yahoo Team",
    points: numberValue(tag(pointsBlock, "total")),
    projected: tag(projectedBlock, "total") ? numberValue(tag(projectedBlock, "total")) : null,
  };
}

function findMatchup(scoreboardXml: string, myTeamKey: string) {
  for (const matchupXml of blocks(scoreboardXml, "matchup")) {
    const teamXmls = blocks(matchupXml, "team");
    const parsed = teamXmls.map(parseScoreTeam).filter((team) => team.teamKey);
    if (parsed.some((team) => team.teamKey === myTeamKey)) return parsed;
  }
  return [];
}

export async function getYahooDashboard(accessToken: string, params: { week?: number; leagueKey?: string }): Promise<YahooApiResponse> {
  const season = String(new Date().getUTCFullYear());
  let teamsXml: string;
  try {
    teamsXml = await yahooFantasyFetch(`/users;use_login=1/games;game_codes=nfl;seasons=${season}/teams`, accessToken);
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 401 || status === 403) {
      return {
        connected: true,
        approvalPending: true,
        message: "Yahoo login is connected, but Fantasy Sports API access is not active yet. Your Yahoo application is still awaiting Fantasy API approval.",
        week: params.week ?? 1,
        season,
        leagues: [],
        matchup: null,
      };
    }
    throw error;
  }

  const ownedTeams = parseUserTeams(teamsXml);
  if (!ownedTeams.length) {
    return {
      connected: true,
      approvalPending: false,
      message: `Yahoo connected, but no ${season} Fantasy Football team was found for this Yahoo account.`,
      week: params.week ?? 1,
      season,
      leagues: [],
      matchup: null,
    };
  }

  const chosen = params.leagueKey
    ? ownedTeams.find((team) => team.leagueKey === params.leagueKey) || ownedTeams[0]
    : ownedTeams[0];

  const leagueXml = await yahooFantasyFetch(`/league/${encodeURIComponent(chosen.leagueKey)}`, accessToken);
  const leagueName = tag(leagueXml, "name") || "Yahoo Fantasy Football";
  const apiCurrentWeek = numberValue(tag(leagueXml, "current_week")) || 1;
  const week = params.week ?? apiCurrentWeek;

  const leagueOptions: YahooLeagueOption[] = ownedTeams.map((team) => ({
    leagueKey: team.leagueKey,
    teamKey: team.teamKey,
    teamName: team.teamName,
    name: team.leagueKey === chosen.leagueKey ? leagueName : team.teamName,
  }));

  const scoreboardXml = await yahooFantasyFetch(`/league/${encodeURIComponent(chosen.leagueKey)}/scoreboard;week=${week}`, accessToken);
  const matchupTeams = findMatchup(scoreboardXml, chosen.teamKey);
  const myScore = matchupTeams.find((team) => team.teamKey === chosen.teamKey);
  const opponentScore = matchupTeams.find((team) => team.teamKey !== chosen.teamKey);

  const [myRoster, opponentRoster] = await Promise.all([
    fetchRoster(chosen.teamKey, week, accessToken),
    opponentScore ? fetchRoster(opponentScore.teamKey, week, accessToken) : Promise.resolve({ starters: [], bench: [] }),
  ]);

  const makeTeam = (
    score: { teamKey: string; name: string; points: number; projected: number | null } | undefined,
    roster: { starters: PlayerLine[]; bench: PlayerLine[] },
    fallbackName: string,
  ): TeamView => ({
    rosterId: Number(score?.teamKey.match(/\.t\.(\d+)$/)?.[1] || 0),
    teamName: score?.name || fallbackName,
    ownerName: "",
    points: score?.points ?? roster.starters.reduce((sum, player) => sum + player.points, 0),
    projected: score?.projected ?? null,
    record: "",
    starters: roster.starters,
    bench: roster.bench,
  });

  const matchup: NormalizedMatchup = {
    provider: "yahoo",
    leagueId: chosen.leagueKey,
    leagueName,
    season,
    week,
    updatedAt: new Date().toISOString(),
    me: makeTeam(myScore, myRoster, chosen.teamName),
    opponent: opponentScore ? makeTeam(opponentScore, opponentRoster, "Opponent") : null,
  };

  return {
    connected: true,
    approvalPending: false,
    message: "Yahoo Fantasy is connected.",
    week,
    season,
    leagues: leagueOptions,
    matchup,
  };
}
