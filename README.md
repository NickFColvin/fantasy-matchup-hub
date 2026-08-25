# Fantasy Matchup Hub

A standalone fantasy football dashboard intended to combine Sleeper and Yahoo matchups on one game-day screen.

## Current MVP

- Side-by-side provider layout on desktop; stacked on mobile.
- Preconfigured for Sleeper username `NickFColvin`; no password/API key is needed.
- Automatically discovers the current NFL season/week and the user's Sleeper leagues.
- Pulls the selected league, rosters, users, weekly matchup, and player map.
- Displays live matchup totals plus player-by-player fantasy points from Sleeper's weekly matchup response.
- Bench can be expanded/collapsed.
- Auto-refreshes Sleeper every 30 seconds.
- Yahoo panel is scaffolded for OAuth integration next.

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

The app opens with `NickFColvin` automatically. You can still override it with a URL parameter if needed:

```text
http://localhost:3000/?sleeper=ANOTHER_USERNAME
```

## Yahoo next phase

1. Register a Yahoo developer application with Fantasy Sports read access.
2. Put the Client ID and Client Secret in `.env.local` (never commit them).
3. Add authorization and callback routes.
4. Store/refresh OAuth tokens server-side.
5. Fetch the user's NFL league/team matchup data and normalize it to the same `NormalizedMatchup` type used by Sleeper.

## Security note

Do not place Yahoo OAuth secrets in client-side code, source control, screenshots, or chat messages. Keep them in local/Vercel environment variables.

## Matchup week behavior

- During NFL preseason, the dashboard defaults to fantasy Week 1 instead of Sleeper's preseason week number.
- During the regular season/postseason, it follows Sleeper's current/display week automatically.
- Previous/Next controls let you browse Weeks 1–18 manually.
