export type PlayerLine = {
  playerId: string;
  slot: string;
  name: string;
  position: string;
  nflTeam: string | null;
  points: number;
  isStarter: boolean;
};

export type TeamView = {
  rosterId: number;
  teamName: string;
  ownerName: string;
  points: number;
  projected: number | null;
  record: string;
  starters: PlayerLine[];
  bench: PlayerLine[];
};

export type NormalizedMatchup = {
  provider: "sleeper" | "yahoo";
  leagueId: string;
  leagueName: string;
  season: string;
  week: number;
  updatedAt: string;
  me: TeamView;
  opponent: TeamView | null;
};

export type SleeperLeagueOption = {
  leagueId: string;
  name: string;
  status: string;
};

export type SleeperApiResponse = {
  username: string;
  userId: string;
  week: number;
  season: string;
  leagues: SleeperLeagueOption[];
  matchup: NormalizedMatchup | null;
};


export type YahooLeagueOption = {
  leagueKey: string;
  teamKey: string;
  teamName: string;
  name: string;
};

export type YahooApiResponse = {
  connected: boolean;
  approvalPending: boolean;
  message: string;
  week: number;
  season: string;
  leagues: YahooLeagueOption[];
  matchup: NormalizedMatchup | null;
};
