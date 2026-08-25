"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import MatchupPanel from "@/components/MatchupPanel";
import type { SleeperApiResponse } from "@/lib/types";

const REFRESH_MS = 30_000;
const DEFAULT_SLEEPER_USERNAME = "NickFColvin";

export default function Home() {
  const [username, setUsername] = useState(DEFAULT_SLEEPER_USERNAME);
  const [savedUsername, setSavedUsername] = useState("");
  const [leagueId, setLeagueId] = useState("");
  const [week, setWeek] = useState<number | null>(null);
  const [data, setData] = useState<SleeperApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const firstLoad = useRef(true);

  const loadSleeper = useCallback(async (name: string, selectedLeague?: string, selectedWeek?: number, silent = false) => {
    if (!name) return;
    if (!silent) setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ username: name });
      if (selectedLeague) qs.set("leagueId", selectedLeague);
      if (selectedWeek) qs.set("week", String(selectedWeek));
      const response = await fetch(`/api/sleeper?${qs.toString()}`, { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Could not load Sleeper");
      setData(json);
      setSavedUsername(name);
      if (json.matchup?.leagueId && !selectedLeague) setLeagueId(json.matchup.leagueId);
      if (typeof json.week === "number") setWeek(json.week);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Sleeper");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!savedUsername) return;
    const id = window.setInterval(() => loadSleeper(savedUsername, leagueId, week || undefined, true), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [savedUsername, leagueId, week, loadSleeper]);

  useEffect(() => {
    if (!firstLoad.current) return;
    firstLoad.current = false;
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("sleeper") || DEFAULT_SLEEPER_USERNAME;
    setUsername(fromUrl);
    void loadSleeper(fromUrl);
  }, [loadSleeper]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = username.trim();
    if (!clean) return;
    setWeek(null);
    void loadSleeper(clean);
  }

  function changeLeague(value: string) {
    setLeagueId(value);
    setWeek(null);
    void loadSleeper(savedUsername || username.trim(), value);
  }


  function changeWeek(nextWeek: number) {
    if (nextWeek < 1 || nextWeek > 18) return;
    setWeek(nextWeek);
    void loadSleeper(savedUsername || username.trim(), leagueId, nextWeek);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <div className="eyebrow">FANTASY FOOTBALL</div>
          <h1>Matchup Hub</h1>
          <p>Yahoo + Sleeper. One game-day screen.</p>
        </div>
        <div className="status-chip"><span className="status-dot" /> Auto-refresh: 30s</div>
      </header>

      <div className="matchup-grid">
        <div className="provider-column">
          {!data?.matchup ? (
            <section className="connect-card sleeper-connect">
              <div className="provider-label">SLEEPER</div>
              <h2>Connect your Sleeper league</h2>
              <p>No password or API key is needed. Enter your public Sleeper username.</p>
              <form onSubmit={submit} className="connect-form">
                <label htmlFor="sleeperUsername">Sleeper username</label>
                <div className="input-row">
                  <input
                    id="sleeperUsername"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="your_username"
                    autoComplete="off"
                  />
                  <button type="submit" disabled={loading || !username.trim()}>{loading ? "Loading…" : "Connect"}</button>
                </div>
              </form>
              {error && <div className="error-box">{error}</div>}
            </section>
          ) : (
            <>
              {data.leagues.length > 1 && (
                <div className="league-picker">
                  <label htmlFor="leagueSelect">Sleeper league</label>
                  <select id="leagueSelect" value={leagueId} onChange={(e) => changeLeague(e.target.value)}>
                    {data.leagues.map((league) => (
                      <option key={league.leagueId} value={league.leagueId}>{league.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="week-nav" aria-label="Sleeper matchup week navigation">
                <button
                  type="button"
                  onClick={() => changeWeek((week || data.week) - 1)}
                  disabled={(week || data.week) <= 1 || loading}
                >
                  ← Previous
                </button>
                <span>Week {week || data.week}</span>
                <button
                  type="button"
                  onClick={() => changeWeek((week || data.week) + 1)}
                  disabled={(week || data.week) >= 18 || loading}
                >
                  Next →
                </button>
              </div>
              <MatchupPanel matchup={data.matchup} providerLabel="SLEEPER" />
              {error && <div className="error-box compact">Refresh error: {error}</div>}
            </>
          )}
        </div>

        <div className="provider-column">
          <section className="connect-card yahoo-connect">
            <div className="provider-label">YAHOO FANTASY</div>
            <h2>Yahoo matchup goes here</h2>
            <p>The layout is ready. Yahoo requires a private OAuth connection, so this panel is the next integration step.</p>
            <div className="fake-scoreboard" aria-label="Yahoo matchup preview">
              <div><span>Your Team</span><strong>0.00</strong></div>
              <span className="preview-vs">VS</span>
              <div className="right-score"><span>Opponent</span><strong>0.00</strong></div>
            </div>
            <button className="yahoo-button" type="button" disabled>Connect Yahoo — next step</button>
            <p className="fine-print">Your Yahoo Client Secret will stay server-side and out of GitHub.</p>
          </section>
        </div>
      </div>

      <footer className="footer-note">
        <strong>MVP 1:</strong> Sleeper matchup totals + player-by-player fantasy points are live-ready. Yahoo OAuth and deeper NFL stat lines come next.
      </footer>
    </main>
  );
}
