"use client";

import { useState } from "react";
import type { NormalizedMatchup, PlayerLine, TeamView } from "@/lib/types";

function PlayerCell({ player, align = "left" }: { player?: PlayerLine; align?: "left" | "right" }) {
  if (!player) return <div className="player-cell empty" />;
  return (
    <div className={`player-cell ${align === "right" ? "right" : ""}`}>
      <div className="player-topline">
        {align === "left" && <span className="slot">{player.slot}</span>}
        <span className="player-name">{player.name}</span>
        {align === "right" && <span className="slot">{player.slot}</span>}
      </div>
      <div className="player-meta">{player.position}{player.nflTeam ? ` • ${player.nflTeam}` : ""}</div>
    </div>
  );
}

function PlayerRows({ me, opponent, bench = false }: { me: TeamView; opponent: TeamView | null; bench?: boolean }) {
  const myPlayers = bench ? me.bench : me.starters;
  const oppPlayers = opponent ? (bench ? opponent.bench : opponent.starters) : [];
  const rows = Math.max(myPlayers.length, oppPlayers.length);

  return (
    <div className="player-list">
      {Array.from({ length: rows }, (_, i) => {
        const mine = myPlayers[i];
        const theirs = oppPlayers[i];
        return (
          <div className="player-row" key={`${mine?.playerId || "x"}-${theirs?.playerId || "y"}-${i}`}>
            <PlayerCell player={mine} />
            <div className="points-pair">
              <span className="player-points mine">{mine ? mine.points.toFixed(2) : "—"}</span>
              <span className="divider">|</span>
              <span className="player-points">{theirs ? theirs.points.toFixed(2) : "—"}</span>
            </div>
            <PlayerCell player={theirs} align="right" />
          </div>
        );
      })}
    </div>
  );
}

export default function MatchupPanel({ matchup, providerLabel }: { matchup: NormalizedMatchup; providerLabel: string }) {
  const [benchOpen, setBenchOpen] = useState(false);
  const opponent = matchup.opponent;
  const lead = opponent ? matchup.me.points - opponent.points : 0;
  const winning = lead > 0;

  return (
    <section className={`matchup-panel ${matchup.provider}`}>
      <div className="provider-bar">
        <div>
          <div className="provider-label">{providerLabel}</div>
          <h2>{matchup.leagueName}</h2>
        </div>
        <span className="live-pill"><span className="pulse" /> LIVE</span>
      </div>

      <div className="scoreboard">
        <div>
          <div className="team-name">{matchup.me.teamName}</div>
          <div className="big-score">{matchup.me.points.toFixed(2)}</div>
          <div className="record">{matchup.me.record}</div>
        </div>
        <div className="vs-block">
          <span>WEEK {matchup.week}</span>
          <strong>VS</strong>
          <span className={winning ? "winning" : lead < 0 ? "losing" : ""}>
            {opponent ? `${lead >= 0 ? "+" : ""}${lead.toFixed(2)}` : "BYE"}
          </span>
        </div>
        <div className="right-score">
          <div className="team-name">{opponent?.teamName || "Bye Week"}</div>
          <div className="big-score">{opponent ? opponent.points.toFixed(2) : "—"}</div>
          <div className="record">{opponent?.record || ""}</div>
        </div>
      </div>

      <div className="lineup-heading">
        <span>YOUR LINEUP</span>
        <span>FANTASY PTS</span>
        <span>OPPONENT</span>
      </div>
      <PlayerRows me={matchup.me} opponent={opponent} />

      {(matchup.me.bench.length > 0 || Boolean(opponent?.bench.length)) && (
        <>
          <button className="bench-button" type="button" onClick={() => setBenchOpen((v) => !v)}>
            {benchOpen ? "Hide bench" : "Show bench"}
          </button>
          {benchOpen && (
            <div className="bench-wrap">
              <div className="bench-label">BENCH</div>
              <PlayerRows me={matchup.me} opponent={opponent} bench />
            </div>
          )}
        </>
      )}

      <div className="updated">Updated {new Date(matchup.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}</div>
    </section>
  );
}
