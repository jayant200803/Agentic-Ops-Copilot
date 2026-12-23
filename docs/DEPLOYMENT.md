# Deployment

```
Frontend (static React)   ->  Vercel
Backend + MCP (Docker)    ->  Render                (or any Docker host)
Database + sign-in        ->  Supabase (Postgres + pgvector + Auth)
LLM                       ->  Groq (any OpenAI-compatible API works)
```

Do the steps in this order. Run the smoke test at the end (section 6).

## 0. Make three secrets
```
python -c "import secrets; print(secrets.token_urlsafe(32))"      # MCP_SECRET
```
Keep it in your password manager. Never commit it. Your Groq key is the second secret, the Supabase database
password the third.

## 1. Supabase (database + Google sign-in)
1. Create a project. Note the **Project URL** (`https://<ref>.supabase.co`) and the **publishable key**
   (Project Settings -> API Keys).
2. SQL editor: run `supabase/schema.sql`, then `supabase/seed.sql`. (If the editor warns about RLS, that is fine:
   the schema turns it on.)
3. **Database connection string** (the **Connect** button -> *Session pooler*). Use the pooler string, not the direct
   one: the direct connection is IPv6-only on the free plan and many hosts cannot reach it. Do **not** use the
   *transaction* pooler (port 6543): the driver's prepared statements do not work through it. Append `?sslmode=require`
   if it is not already there. This is `DATABASE_URL`.
4. Demo data (optional): from your machine, `cd backend && DATABASE_URL=<that string> python -m scripts.load_demo_data`.
5. Authentication -> Sign In / Providers -> Google: enable it with an OAuth client's ID and secret.
   For production create a **new** Google OAuth client (do not reuse a development one), with the authorized
   redirect URI `https://<ref>.supabase.co/auth/v1/callback`, and set the consent screen to **In production**.
   Otherwise only your listed test users can sign in.
6. Authentication -> URL Configuration: **Site URL** = your Vercel address; add `https://<your-vercel-address>/app`
   to **Redirect URLs**.

## 2. Backend -> Render (Docker)
1. New -> **Web Service**, connect the GitHub repository. Set **Root Directory** = `backend`, **Language** = Docker,
   instance type **Free** (512 MB RAM is enough: the app plus its embedding model run inside it). Render provides
   `PORT`; the Dockerfile already listens on it. Pick the region nearest your Supabase project.
2. Add these **Environment Variables** (Render's "Add from .env" accepts them pasted as `NAME=value` lines):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Supabase session-pooler string from step 1.3, with `?sslmode=require` |
   | `LLM_API_KEY` | your Groq (or other provider) key |
   | `MCP_SECRET` | the random string from step 0 |
   | `SUPABASE_URL` | `https://<ref>.supabase.co` (the backend verifies sign-in tokens against this project's public keys) |
   | `APP_ENV` | `production` (the app then refuses to start unless sign-in, `MCP_SECRET` and `CORS_ORIGINS` are set) |
   | `CORS_ORIGINS` | your exact Vercel address, `https://...`, no trailing slash (comma-separate several). Use a placeholder such as `https://example.com` until Vercel gives you the real one, then update it. |
   | `SMTP_PASSWORD` | only if you send real email |

   The model, LLM address, `AI_DISCLOSURE` and `RETENTION_DAYS` have working defaults: leave them unset (do not set
   `RETENTION_DAYS` to an empty value). Leave `MCP_URL` unset: the agent calls the tool server inside the same container.
   Put letters and digits only in the database password, or URL-encode any symbol, otherwise the connection string breaks.
3. Wait for the build, then open `https://<service>.onrender.com/health` (should say ok) and `/health/deep` (database ok).
   `password authentication failed` in the logs means the password in `DATABASE_URL` is not the one Supabase has.

Hosting alternatives: Hugging Face Spaces no longer offers free Docker Spaces (a paid plan is required), so this guide
uses Render's free plan. Any Docker host works because the image is plain Docker.

## 3. Frontend -> Vercel
1. Import the repository, **Root Directory** = `frontend`.
2. Environment variables (these are baked in at build time: change one and you must **redeploy**):
   - `VITE_API_URL` = the backend address (`https://<service>.onrender.com`), no trailing slash
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` = the project URL and publishable key
   - optional `VITE_GA_ID`
3. Deploy. `vercel.json` already sets the build. Every page has its own HTML file, so refreshing any URL works.
4. Update `SITE.url` in `frontend/src/lib/site.ts` and the address in `public/sitemap.xml` / `robots.txt`
   to your real domain, then redeploy.

## 4. Keep it awake
Free hosts sleep or pause when idle (Render's free plan sleeps after about 15 minutes), which looks like "the
project stopped working".
- Create a free uptime monitor (for example UptimeRobot) that requests `https://<service>.onrender.com/health/deep`
  every 5 minutes. It keeps the service awake and, because the request reaches the database, helps keep a free
  Supabase project from pausing. Check Supabase's current inactivity policy.
- Cold starts still take a while. For the weeks you are interviewing, an always-on plan is worth it.

## 5. The AI quota
The free Groq plan allows about 100 requests a day for the default model, enough for roughly 20 ticket
investigations. When it runs out the app says it is busy. Add a payment method (Developer tier) before you share the link.

## 6. Check it from the outside
```
cd backend
python -m scripts.smoke_test --frontend https://<vercel-address> --backend https://<service>.onrender.com --production
```
Every line must say PASS (pages open, backend and database up, CORS correct, every private endpoint refuses
strangers, the tool server refuses strangers, API docs hidden). Re-run it any time something seems wrong; the failing
line names the setting to fix.

## Security notes
- The tool server at `/mcp` is protected by `MCP_SECRET`. Other MCP clients (see `MCP_CLIENTS.md`) must send it too.
- The database turns on row-level security for every table at startup (`app/db/lockdown.py`), so the public Supabase
  Data API cannot read or write the app's data with the publishable key.
- Known: `react-router` v6 has published advisories (open-redirect and ReDoS). The app does not pass user-controlled
  addresses to its router and the fix is a breaking v7 upgrade; revisit when the static-site generator supports it.
