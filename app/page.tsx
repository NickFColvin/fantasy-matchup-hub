"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import MatchupPanel from "@/components/MatchupPanel";
import type { SleeperApiResponse, YahooApiResponse } from "@/lib/types";

const REFRESH_MS = 30_000;
const SLEEPER_USERNAME_KEY = "matchupHub.sleeperUsername";
const SLEEPER_LEAGUE_KEY = "matchupHub.sleeperLeagueId";

export default function Home() {
  const [username, setUsername] = useState("");
  const [savedUsername, setSavedUsername] = useState("");
  const [leagueId, setLeagueId] = useState("");
  const [week, setWeek] = useState<number | null>(null);
  const [data, setData] = useState<SleeperApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const firstLoad = useRef(true);

  const [yahooConnected, setYahooConnected] = useState(false);
  const [yahooData, setYahooData] = useState<YahooApiResponse | null>(null);
  const [yahooLeagueKey, setYahooLeagueKey] = useState("");
  const [yahooWeek, setYahooWeek] = useState<number | null>(null);
  const [yahooLoading, setYahooLoading] = useState(false);
  const [yahooError, setYahooError] = useState("");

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
      window.localStorage.setItem(SLEEPER_USERNAME_KEY, name);
      const resolvedLeagueId = selectedLeague || json.matchup?.leagueId || "";
      if (resolvedLeagueId) {
        setLeagueId(resolvedLeagueId);
        window.localStorage.setItem(SLEEPER_LEAGUE_KEY, resolvedLeagueId);
      }
      if (typeof json.week === "number") setWeek(json.week);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Sleeper");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadYahoo = useCallback(async (selectedLeague?: string, selectedWeek?: number, silent = false) => {
    if (!silent) setYahooLoading(true);
    setYahooError("");
    try {
      const qs = new URLSearchParams();
      if (selectedLeague) qs.set("leagueKey", selectedLeague);
      if (selectedWeek) qs.set("week", String(selectedWeek));
      const response = await fetch(`/api/yahoo${qs.size ? `?${qs.toString()}` : ""}`, { cache: "no-store" });
      const json = await response.json();
      if (response.status === 401) {
        setYahooConnected(false);
        setYahooData(null);
        return;
      }
      if (!response.ok) throw new Error(json.error || "Could not load Yahoo Fantasy");
      setYahooConnected(true);
      setYahooData(json);
      if (json.matchup?.leagueId && !selectedLeague) setYahooLeagueKey(json.matchup.leagueId);
      if (typeof json.week === "number") setYahooWeek(json.week);
    } catch (e) {
      setYahooError(e instanceof Error ? e.message : "Could not load Yahoo Fantasy");
    } finally {
      if (!silent) setYahooLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!savedUsername) return;
    const id = window.setInterval(() => loadSleeper(savedUsername, leagueId, week || undefined, true), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [savedUsername, leagueId, week, loadSleeper]);

  useEffect(() => {
    if (!yahooConnected) return;
    const id = window.setInterval(() => loadYahoo(yahooLeagueKey || undefined, yahooWeek || undefined, true), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [yahooConnected, yahooLeagueKey, yahooWeek, loadYahoo]);

  useEffect(() => {
    if (!firstLoad.current) return;
    firstLoad.current = false;
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("sleeper")?.trim() || "";
    const rememberedUsername = window.localStorage.getItem(SLEEPER_USERNAME_KEY)?.trim() || "";
    const rememberedLeague = window.localStorage.getItem(SLEEPER_LEAGUE_KEY)?.trim() || "";
    const initialUsername = fromUrl || rememberedUsername;

    if (initialUsername) {
      setUsername(initialUsername);
      setLeagueId(rememberedLeague);
      void loadSleeper(initialUsername, fromUrl ? undefined : rememberedLeague || undefined);
    }

    void fetch("/api/yahoo/status", { cache: "no-store" })
      .then((response) => response.json())
      .then((status) => {
        setYahooConnected(Boolean(status.connected));
        if (status.connected) void loadYahoo();
      })
      .catch(() => undefined);

    const oauthError = params.get("yahoo_error");
    if (oauthError) setYahooError(`Yahoo authorization failed: ${oauthError}`);
    if (params.has("yahoo") || params.has("yahoo_error")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [loadSleeper, loadYahoo]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = username.trim();
    if (!clean) return;
    setWeek(null);
    void loadSleeper(clean);
  }

  function changeLeague(value: string) {
    setLeagueId(value);
    window.localStorage.setItem(SLEEPER_LEAGUE_KEY, value);
    setWeek(null);
    void loadSleeper(savedUsername || username.trim(), value);
  }

  function changeWeek(nextWeek: number) {
    if (nextWeek < 1 || nextWeek > 18) return;
    setWeek(nextWeek);
    void loadSleeper(savedUsername || username.trim(), leagueId, nextWeek);
  }

  function disconnectSleeper() {
    setData(null);
    setSavedUsername("");
    setUsername("");
    setLeagueId("");
    setWeek(null);
    setError("");
    window.localStorage.removeItem(SLEEPER_USERNAME_KEY);
    window.localStorage.removeItem(SLEEPER_LEAGUE_KEY);
  }

  function changeYahooLeague(value: string) {
    setYahooLeagueKey(value);
    setYahooWeek(null);
    void loadYahoo(value);
  }

  function changeYahooWeek(nextWeek: number) {
    if (nextWeek < 1 || nextWeek > 18) return;
    setYahooWeek(nextWeek);
    void loadYahoo(yahooLeagueKey || undefined, nextWeek);
  }

  async function disconnectYahoo() {
    await fetch("/api/auth/yahoo/disconnect", { method: "POST" });
    setYahooConnected(false);
    setYahooData(null);
    setYahooLeagueKey("");
    setYahooWeek(null);
    setYahooError("");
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
                  <input id="sleeperUsername" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="your_username" autoComplete="off" />
                  <button type="submit" disabled={loading || !username.trim()}>{loading ? "Loading…" : "Connect"}</button>
                </div>
              </form>
              {error && <div className="error-box">{error}</div>}
            </section>
          ) : (
            <>
              <div className="provider-tools sleeper-tools">
                <div className="connected-user" title={savedUsername}>
                  <span className="status-dot" /> Sleeper: @{savedUsername}
                </div>
                {data.leagues.length > 1 && (
                  <div className="league-picker sleeper-picker">
                    <label htmlFor="leagueSelect">Sleeper league</label>
                    <select id="leagueSelect" value={leagueId} onChange={(e) => changeLeague(e.target.value)}>
                      {data.leagues.map((league) => <option key={league.leagueId} value={league.leagueId}>{league.name}</option>)}
                    </select>
                  </div>
                )}
                <button className="disconnect-button" type="button" onClick={disconnectSleeper}>Change Sleeper user</button>
              </div>
              <div className="week-nav" aria-label="Sleeper matchup week navigation">
                <button type="button" onClick={() => changeWeek((week || data.week) - 1)} disabled={(week || data.week) <= 1 || loading}>← Previous</button>
                <span>Week {week || data.week}</span>
                <button type="button" onClick={() => changeWeek((week || data.week) + 1)} disabled={(week || data.week) >= 18 || loading}>Next →</button>
              </div>
              <MatchupPanel matchup={data.matchup} providerLabel="SLEEPER" />
              {error && <div className="error-box compact">Refresh error: {error}</div>}
            </>
          )}
        </div>

        <div className="provider-column">
          {yahooData?.matchup ? (
            <>
              <div className="provider-tools">
                {yahooData.leagues.length > 1 && (
                  <div className="league-picker yahoo-picker">
                    <label htmlFor="yahooLeagueSelect">Yahoo league</label>
                    <select id="yahooLeagueSelect" value={yahooLeagueKey} onChange={(e) => changeYahooLeague(e.target.value)}>
                      {yahooData.leagues.map((league) => <option key={league.leagueKey} value={league.leagueKey}>{league.name}</option>)}
                    </select>
                  </div>
                )}
                <button className="disconnect-button" type="button" onClick={disconnectYahoo}>Disconnect Yahoo</button>
              </div>
              <div className="week-nav yahoo-week" aria-label="Yahoo matchup week navigation">
                <button type="button" onClick={() => changeYahooWeek((yahooWeek || yahooData.week) - 1)} disabled={(yahooWeek || yahooData.week) <= 1 || yahooLoading}>← Previous</button>
                <span>Week {yahooWeek || yahooData.week}</span>
                <button type="button" onClick={() => changeYahooWeek((yahooWeek || yahooData.week) + 1)} disabled={(yahooWeek || yahooData.week) >= 18 || yahooLoading}>Next →</button>
              </div>
              <MatchupPanel matchup={yahooData.matchup} providerLabel="YAHOO FANTASY" />
              {yahooError && <div className="error-box compact">Refresh error: {yahooError}</div>}
            </>
          ) : yahooConnected ? (
            <section className="connect-card yahoo-connect">
              <div className="provider-label">YAHOO FANTASY</div>
              <h2>{yahooData?.approvalPending ? "Yahoo connected — API approval pending" : "Yahoo is connected"}</h2>
              <p>{yahooData?.message || "Checking your Yahoo Fantasy Football access…"}</p>
              <div className="connection-state">
                <span className="status-dot" /> OAuth connection active
              </div>
              {yahooData?.approvalPending && (
                <div className="pending-box">
                  Your login flow is ready. As soon as Yahoo activates Fantasy Sports API access for your application, this panel can load your real league, matchup, roster and player scoring.
                </div>
              )}
              <button className="yahoo-button secondary" type="button" onClick={() => loadYahoo()} disabled={yahooLoading}>{yahooLoading ? "Checking…" : "Check Yahoo access"}</button>
              <button className="disconnect-button full" type="button" onClick={disconnectYahoo}>Disconnect Yahoo</button>
              {yahooError && <div className="error-box">{yahooError}</div>}
            </section>
          ) : (
            <section className="connect-card yahoo-connect">
              <div className="provider-label">YAHOO FANTASY</div>
              <h2>Connect your Yahoo league</h2>
              <p>Sign in through Yahoo. Your password never touches Matchup Hub; Yahoo returns secure OAuth tokens to the server.</p>
              <div className="fake-scoreboard" aria-label="Yahoo matchup preview">
                <div><span>Your Team</span><strong>0.00</strong></div>
                <span className="preview-vs">VS</span>
                <div className="right-score"><span>Opponent</span><strong>0.00</strong></div>
              </div>
              <a className="yahoo-button yahoo-link" href="/api/auth/yahoo">Connect Yahoo</a>
              <p className="fine-print">Your Yahoo Client Secret stays server-side in Vercel and is never sent to the browser.</p>
              {yahooError && <div className="error-box">{yahooError}</div>}
            </section>
          )}
        </div>
      </div>

      <footer className="footer-note">
        <strong>Multi-user ready:</strong> Sleeper connections are saved only in each visitor’s browser. Yahoo uses a separate OAuth session for each visitor; full Yahoo matchup data appears once Yahoo approves Fantasy API access.
      </footer>
    </main>
  );
}
