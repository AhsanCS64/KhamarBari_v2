# Chashi on the landing page and dashboard

## Daily brief

The Daily Brief in Chashi opens with today's focus and a ranked list of actions. Below it, the brief compares yesterday's recorded production and sales with the previous completed day, shows the last seven completed days, and labels today's figures as in progress. The brief identifies missing readings and keeps recorded zeroes visible. A percentage comparison requires the same reporting branches and a nonzero prior value.

The schedule shows past-due, today, and upcoming deliveries and expected harvests through the next six dates. The complete counts are shown even if only the first three records fit in a list. When an input fails, the brief identifies the unavailable checks and keeps the sections that loaded.

Open **Ask Chashi** and choose **Daily Brief**, or type “Show my daily brief” or “দৈনিক সারাংশ দেখান”. The brief follows the selected branch, and Chashi keeps your draft when you switch views.

The authenticated endpoint is `GET /api/dashboard/chashi/brief`. It uses Asia/Dhaka dates, enforces role and branch access on the server, and reuses the order tracker's allocation for shortfalls. The brief refreshes on demand and while its view is open in Chashi. It runs without a Gemini key.

## Dashboard questions

Open **Ask Chashi** on the dashboard. Choose **More questions** for examples available to your role. The lightbulb brings the suggestions back during a conversation. Chashi answers first, with the branch and dates underneath. Choose **View breakdown** to see all the figures, including zeroes.

| Try asking | Result |
| --- | --- |
| What needs attention? | Current alerts, upcoming harvests and deliveries, and pending reviews. Only nonzero counts appear. |
| Farm summary | Expand a section to see its figures and links to pages you can access. |
| Milk sales last 7 days | Quantity sold, sales, payments and balances for one product category. Follow up with “What about eggs?” or “Compare with previous period”. |
| Production last month | Recorded output by product. Try “What about milk?”, then “How much of that did we sell?” or “Daily average”. Averages divide recorded totals by all calendar days in the period. |
| Compare milk production February 2024 vs January 2024 | Change from the second period to the first. An English month without a year means the most recent occurrence, up to today. |
| এই মাস ও গত মাসের খরচ তুলনা করুন | Expenses and net income for this month to date and the previous calendar month. |
| Production 2026-01-01 to 2026-01-31 | Output for the inclusive date range, with separate field harvest and seafood totals. |
| Order forecast | Active orders grouped by readiness estimate from the order tracker. |
| Complaint status | Counts by status for complaints visible to the signed-in user. |
| Record a sale | A link to the dashboard form. Only the user can submit the form. |

Dates use Asia/Dhaka. Weeks start on Sunday. “Last week” means the previous full week. “Last 7 days” includes today. Explicit dates use YYYY-MM-DD with English or Bangla digits. A custom range can cover up to 366 days through today. Lifetime sales uses every dated sale through today and has no previous-period comparison. Sales, expenses, production and attendance support comparisons. Other sections and the current workforce count are snapshots.

Signed-in questions use `POST /api/dashboard/chashi/ask`. Gemini selects read-only tools for the signed-in role, sees the results and can make another call before answering. Chashi can combine sales, expenses, production and attendance across time, check order risks and stock, and examine a named enclosure. Use **Check the figures** when an answer combines several reports. Follow-up questions carry the preceding question, validated filters and any clarification. Changing account, role or branch clears the in-memory chat.

The server checks farm, branch, role and record visibility on all reads. Gemini receives the questions and permitted summaries. Farm record labels returned by tools use temporary placeholders and are restored for the signed-in reader. Chashi offers the figures already verified if Gemini times out. Straightforward lookups can also use the structured `POST /api/dashboard/chashi` fallback when scope and time are clear. The two routes share scope and validation rules. A fallback response can carry a reason such as `busy` for provider throttling, `app_limit` for Chashi’s own limit, or `not_configured` when the server has no Gemini key.

## Sales and production rankings

Ask “Which enclosure brought in the most sales?”, “Which product did I sell most?” or “Which product did we produce most?” Without a date, a ranking covers the last 30 days through today. Follow up with “Last 7 days”, “By revenue”, “By quantity”, “In kg” or “Compare”. Dates, filters and the ranking stay together as you change the time window. A tie is reported as a tie.

“Sold most” ranks product quantities. “Most sales” ranks gross sales value, including outstanding balances. You can also rank by money received, unpaid balances or record count. Ranking by product keeps different crops separate and uses meat yield for slaughter records. When output uses different units, compare products within the same unit or use revenue for a common measure.

In **Sold Items**, choose the branch and product, then choose **Source enclosure** only when the entire sale came from that enclosure. Mixed sources, old sales with no source and automatic order fulfilments remain unassigned. Chashi shows the unlinked amount separately. The stock check uses cumulative recorded output and sales in the branch and enclosure. It does not trace individual batches or reconstruct source history. Linking a product sale does not change the live animal count.

Rankings enforce access to the source and to enclosures or branches when applicable. The server builds fixed MongoDB aggregations with a four-second query limit and at most ten result rows per period. Gemini sees rankings with temporary labels. The signed-in reader sees the corresponding names in the answer and can open the breakdown. Entry actions link to forms for the farmer to review and submit.

## Local setup

Use Node 22.12+ or Node 24 and npm. The installer expects a KhamarBari v2 project with root, frontend and backend packages. It matches each integration point once, refuses collisions with new source files, backs up existing target files outside the project, adds the official @google/genai SDK to both server entry points and updates npm lockfiles. It uses the current stable npm version at install time and pins the resolved version. It never changes real environment files, publishes code or runs deployment commands.

For an existing installation, run these from the project root.

    npm install --prefix backend
    npm install --prefix frontend
    npm run check:chatbot --prefix backend
    npm run test:chatbot --prefix backend
    npm run test:chatbot --prefix frontend
    npm run build --prefix frontend
    npm run dev --prefix backend

In another terminal run `npm run dev --prefix frontend`. Keep your existing MongoDB and JWT settings. On a new machine create each app's .env from its example and fill in the existing required settings. The server connects to MongoDB at startup. Use the existing replica set for application features that use transactions. Visit http://localhost:5173/ and open Ask Chashi. With an empty key you get local FAQ answers. Enter the key in backend/.env only and restart to enable Gemini. Never use a VITE_ prefix for secrets.

## Vercel

Keep the existing two projects and routing files. Use a supported Node 22 or 24 runtime. Keep the existing Vercel install and build settings. Allow a function duration of at least 20 seconds. The Express backend has no compilation step. The backend check loads the production entry dependencies without starting a listener.

1. In the backend project's environment keep MONGODB_URI, JWT_SECRET and existing CORS_ORIGIN. Set CHATBOT_ENABLED=true, GEMINI_API_KEY, GEMINI_MODEL=gemini-3.1-flash-lite, CHATBOT_DAILY_LIMIT=500 and CHATBOT_ORIGINS to the exact frontend origin, for example https://khamar-bari-v2-rho.vercel.app. Use no trailing slash. Separate explicit preview origins with commas. The database account must be able to create the TTL index on public_chat_limits or have a matching index already provisioned with sufficient permissions.
2. In the frontend project set VITE_API_URL to the existing API including /api, for example https://khamarbari-backend.vercel.app/api. Set VITE_CHATBOT_ENABLED=true. Keep the Gemini key exclusively on the backend. Restart after local env changes and redeploy backend then frontend when ready.
3. Verify a general how-to question returns mode assistant, then verify a platform count. Greetings run locally. Check the public API response mode to distinguish reviewed FAQ answers from generated wording. Check provider usage and Vercel function status without logging visitor messages. Set provider quota and billing controls. Disable the API with CHATBOT_ENABLED=false and hide the launcher with VITE_CHATBOT_ENABLED=false.

## Public assistant privacy and counting policy

The chat accepts only message (500 characters), previous (up to six allowed topic IDs) and language. Never pass cookies, JWTs, account context, URL referrers or chat transcripts. Only the current question, topic labels and language are sent to Gemini. Pattern checks reject common credential formats, personal identifiers and injection attempts but cannot identify every possible secret typed in free text. The notice reminds visitors not to submit sensitive data. Review provider data terms before launch. Chat turns stay in component memory, up to twelve per tab across in-app navigation. Clear the chat or reload the page to reset.

Chashi handles recognized platform totals directly using fixed database queries after rate limiting. These requests work without a Gemini key. The model cannot initiate a database query or supply filters. For other questions Gemini can select up to two reviewed answers through a single validated function call.

Farm businesses are active farm records with a qualifying active owner, grouped by trimmed upper-case license. Companies and farms are one metric. Branches, workforce entries and enclosures are not organizations or login accounts. User totals count distinct valid contact numbers of active provisioned login accounts attached to eligible active farms, including staff. They do not measure recent usage or verify branch access. Recognizable test labels, example domains, deletion flags, invalid fields, pending accounts and archived farms are filtered. There is no authoritative test flag or unique license constraint in the schema. Chashi reports the count of qualifying farm businesses. User totals below 20 are withheld and larger user totals are rounded down to tens. No timeframe, breakdowns, or individual verification. Warm instances cache each aggregate for three minutes. Coarsening limits inference but cannot eliminate longitudinal inference.

The limiter uses MongoDB atomic counters with expiring HMAC identifiers. It stores no chat messages or raw addresses. Limits are eight requests per minute and eighty per UTC day per address plus an overall daily cap. Direct Vercel forwarding is assumed. Reassess trusted IP handling for a custom upstream proxy. Origin checks limit browser access and are not authentication. The limiter fails closed to FAQ mode if unavailable. The API uses generic errors, no chat logging, one model request with bounded timeout and no automatic resubmission. Rate limits protect paid operations. Configure edge request limits as appropriate for abusive traffic.

## Maintenance and changed files

- Run `npm run test:chatbot:launch --prefix backend` with `CHASHI_QA_URI` set to a fresh `chashi_qa_*` database on a local MongoDB replica set. The suite signs in all seven roles and creates records through the app’s API. Set `CHASHI_QA_GEMINI=1` to also exercise the English, Bangla and Banglish question matrix with the configured server key. The Gemini matrix is paced and can take several minutes.

- frontend/src/routes/AppRouter.jsx mounts Chashi in the shared layout. The launcher and chat panel are hidden on /login and /signup. frontend/src/components/chatbot contains ChatLauncher.jsx, ChatPanel.jsx, client.js and chat.css. Chashi and the About page share profile URLs in frontend/src/lib/teamProfiles.js. Register new link IDs in client.js and the server link enum. Markdown supports bold and line breaks. All other text is escaped by React.
- backend/src/chatbot contains router.js, assistant.js, prompt.js, policy.js, knowledge.json, statistics.js and limit.js. Edit knowledge.json using en, bn, latin, keywords and links. Keep keys stable for topic history. Verify each new claim against its route, controller and working UI. Add regression cases in backend/test/chatbot.test.js. Keep tool names and fixed database pipelines separate from editable answers.
- backend/src/app.js installs strict chat middleware before application middleware. backend/api/index.js defers chat DB access until needed. backend/src/config/env.js reads configuration. backend/src/config/db.js redacts connection failures. Both .env.example files document public and server flags. The root and backend manifests and npm lockfiles support existing entry points.
- backend/test/chatbot.test.js uses Node's test runner, synthetic inputs and injected services. Run the full existing backend suite separately with `cd backend` then `node --test` in a test environment. Do not point integration fixtures at production.

## Before enabling production

- At 320, 390, 768 and 1440 px widths verify no horizontal overflow, keyboard focus, Escape, scrolling, Bengali input, clear during a request, collapse and reopen, retry after offline, and return from /about. Verify chat history and drafts persist across /contact, /farm-scene and /dashboard. Verify the launcher and panel are absent on /login and /signup.
- In browser Network confirm opening sends no API request. Check that POST /api/chatbot/message has no Authorization, cookies or referrer. Test an unauthenticated session and a signed-in browser visiting /. Verify no prior text reaches a second tab.
- Test a staged key with English, Bangla, Banglish and mixed questions. Try a private company lookup, a request for filtered totals and an attempted instruction override. Verify approved totals using controlled fixtures in an isolated staging database. Exercise quota, timeouts, database outage and the distributed limiter. Confirm regular signup, login, dashboard access and existing routes still work.
- If needed, restore the original changed files and lockfiles from the dated backup, remove only files listed as new in its manifest, and reinstall dependencies. Review local changes before restoring.
