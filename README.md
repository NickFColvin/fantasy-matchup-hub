# Fantasy Matchup Hub

A standalone Next.js fantasy football dashboard that puts a Sleeper matchup and a Yahoo Fantasy matchup side-by-side.

## Current functionality

- Sleeper auto-connects to `NickFColvin`
- Sleeper weekly matchup, starters, bench and player fantasy points
- Preseason defaults to Fantasy Week 1
- Previous/Next week navigation
- Yahoo OAuth 2.0 authorization-code flow
- Server-only Yahoo Client Secret
- Secure HttpOnly Yahoo access/refresh token cookies
- Yahoo Fantasy API approval-pending state
- Yahoo matchup/roster normalization is ready to load once Fantasy API access is approved
- 30-second game-day refresh

## Yahoo environment variables

Set these in Vercel Production (and `.env.local` for local development):

```text
YAHOO_CLIENT_ID=...
YAHOO_CLIENT_SECRET=...
YAHOO_REDIRECT_URI=https://fantasy-matchup-hub-ez8l.vercel.app/api/auth/yahoo/callback
```

Never commit real Yahoo secrets to GitHub.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

> Note: Yahoo currently requires an HTTPS redirect URI for the registered developer application, so production on Vercel is the primary Yahoo OAuth test environment.

## Phone app / PWA

This project is installable as a Progressive Web App on iPhone and Android. It includes a web app manifest, Apple touch icon, Android/maskable icons, standalone display mode, and a lightweight service worker. On Android, supported browsers can show an Install prompt. On iPhone, open the production URL in Safari, tap Share, then Add to Home Screen.
