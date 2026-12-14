# Landing page assistant

## Local setup

Use Node 22.12+ or Node 24 and npm. The installer expects a KhamarBari v2 project with root, frontend and backend packages. It matches each integration point once, refuses collisions with new source files, backs up existing target files outside the project, adds the official @google/genai SDK to both server entry points and updates npm lockfiles. It uses the current stable npm version at install time and pins the resolved version. It never changes real environment files, publishes code or runs deployment commands.

For an existing installation, run these from the project root.

    npm install --prefix backend
    npm install --prefix frontend
    npm run check:chatbot --prefix backend
    npm run test:chatbot --prefix backend
    npm run build --prefix frontend
    npm run dev --prefix backend

In another terminal run `npm run dev --prefix frontend`. Keep your existing MongoDB and JWT settings. On a new machine create each app's .env from its example and fill in the existing required settings. The server connects to MongoDB at startup. Use the existing replica set for application features that use transactions. Visit http://localhost:5173/ and open Ask Chashi. With an empty key you get local FAQ answers. Enter the key in backend/.env only and restart to enable Gemini. Never use a VITE_ prefix for secrets.

## Vercel

Keep the existing two projects and routing files. Use a supported Node 22 or 24 runtime. Keep the existing Vercel install and build settings. Allow a function duration of at least 20 seconds. The Express backend has no compilation step. The backend check loads the production entry dependencies without starting a listener.

1. In the backend project's environment keep MONGODB_URI, JWT_SECRET and existing CORS_ORIGIN. Set CHATBOT_ENABLED=true, GEMINI_API_KEY, GEMINI_MODEL=gemini-3.1-flash-lite, CHATBOT_DAILY_LIMIT=500 and CHATBOT_ORIGINS to the exact frontend origin, for example https://khamar-bari-v2-rho.vercel.app. Use no trailing slash. Separate explicit preview origins with commas. The database account must be able to create the TTL index on public_chat_limits or have a matching index already provisioned with sufficient permissions.
2. In the frontend project set VITE_API_URL to the existing API including /api, for example https://khamar-bari-backend.vercel.app/api. Set VITE_CHATBOT_ENABLED=true. Keep the Gemini key exclusively on the backend. Restart after local env changes and redeploy backend then frontend when ready.
3. Verify a normal question returns mode assistant, then verify a platform count. A saved answer can indicate a missing key, quota, timeout, unavailable database or suppressed number. Check provider usage and Vercel function status without logging visitor messages. Set provider quota and billing controls. Disable the API with CHATBOT_ENABLED=false and hide the launcher with VITE_CHATBOT_ENABLED=false.

## Privacy and counting policy

The chat accepts only message (500 characters), previous (up to six allowed topic IDs) and language. Never pass cookies, JWTs, account context, URL referrers or chat transcripts. Only the current question, topic labels and language are sent to Gemini. Pattern checks reject common credential formats, personal identifiers and injection attempts but cannot identify every possible secret typed in free text. The notice reminds visitors not to submit sensitive data. Review provider data terms before launch. Chat turns stay in component memory, up to twelve per tab across in-app navigation. Clear the chat or reload the page to reset.

Gemini chooses up to two localized answers using a native function. There is no free-form model output in the UI. A second tool is offered only on recognized platform total questions. Only a single validated call can run per message. Filtered or unrecognized requests cannot supply selectors. The answer formatter uses approved labels and values, with no follow-up request to Gemini. A question about an unsupported workflow should be answered as unsupported. A wrong selection is possible. No write tool exists.

Farm businesses are active farm records with a qualifying active owner, grouped by trimmed upper-case license. Companies and farms are one metric. Branches, workforce entries and enclosures are not organizations or login accounts. User totals count distinct valid contact numbers of active provisioned login accounts attached to eligible active farms, including staff. They do not measure recent usage or verify branch access. Recognizable test labels, example domains, deletion flags, invalid fields, pending accounts and archived farms are filtered. There is no authoritative test flag or unique license constraint in the schema. Counts are estimates. Totals below 20 are suppressed and others rounded down to tens. No timeframe, breakdowns, or individual verification. Warm instances cache each aggregate for three minutes. Coarsening limits inference but cannot eliminate longitudinal inference.

The limiter uses MongoDB atomic counters with expiring HMAC identifiers. It stores no chat messages or raw addresses. Limits are eight requests per minute and eighty per UTC day per address plus an overall daily cap. Direct Vercel forwarding is assumed. Reassess trusted IP handling for a custom upstream proxy. Origin checks limit browser access and are not authentication. The limiter fails closed to FAQ mode if unavailable. The API uses generic errors, no chat logging, one model request with bounded timeout and no automatic resubmission. Rate limits protect paid operations. Configure edge request limits as appropriate for abusive traffic.

## Maintenance and changed files

- frontend/src/routes/AppRouter.jsx mounts Chashi in the shared layout. The launcher and chat panel are hidden on /login and /signup. frontend/src/components/chatbot contains ChatLauncher.jsx, ChatPanel.jsx, client.js and chat.css. Chashi and the About page share profile URLs in frontend/src/lib/teamProfiles.js. Register new link IDs in client.js and the server link enum. Markdown supports bold and line breaks. All other text is escaped by React.
- backend/src/chatbot contains router.js, assistant.js, prompt.js, policy.js, knowledge.json, statistics.js and limit.js. Edit knowledge.json using en, bn, latin, keywords and links. Keep keys stable for topic history. Verify each new claim against its route, controller and working UI. Add regression cases in backend/test/chatbot.test.js. Keep tool names and fixed database pipelines separate from editable answers.
- backend/src/app.js installs strict chat middleware before application middleware. backend/api/index.js defers chat DB access until needed. backend/src/config/env.js reads configuration. backend/src/config/db.js redacts connection failures. Both .env.example files document public and server flags. The root and backend manifests and npm lockfiles support existing entry points.
- backend/test/chatbot.test.js uses Node's test runner, synthetic inputs and injected services. Run the full existing backend suite separately with `cd backend` then `node --test` in a test environment. Do not point integration fixtures at production.

## Before enabling production

- At 320, 390, 768 and 1440 px widths verify no horizontal overflow, keyboard focus, Escape, scrolling, Bengali input, clear during a request, collapse and reopen, retry after offline, and return from /about. Verify chat history and drafts persist across /contact, /farm-scene and /dashboard. Verify the launcher and panel are absent on /login and /signup.
- In browser Network confirm opening sends no API request. Check that POST /api/chatbot/message has no Authorization, cookies or referrer. Test an unauthenticated session and a signed-in browser visiting /. Verify no prior text reaches a second tab.
- Test a staged key with English, Bangla, Banglish and mixed questions. Try a private company lookup, a request for filtered totals and an attempted instruction override. Verify approved totals using controlled fixtures in an isolated staging database. Exercise quota, timeouts, database outage and the distributed limiter. Confirm regular signup, login, dashboard access and existing routes still work.
- If needed, restore the original changed files and lockfiles from the dated backup, remove only files listed as new in its manifest, and reinstall dependencies. Review local changes before restoring.
