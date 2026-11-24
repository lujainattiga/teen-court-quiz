# Teen Court private AI testing

This project includes a local-only Node backend for private testing. It binds to `127.0.0.1`, does not log request bodies, and uses `store: false` for OpenAI Responses API calls. It is not configured for public deployment.

## Setup

1. Add your API key only to `.env` after `OPENAI_API_KEY=`. Do not add it to browser files or commit it.
2. Run `npm install`.
3. Run `npm start`.
4. Visit `http://127.0.0.1:3000`.

For browser-based private testing, `teen-court-config.js` sets `localTestEnabled: true`. This is honored only when the quiz is opened at `localhost` or `127.0.0.1`; it does not change the `enabled` or `privacyApproved` coordinator gates, which remain `false`. Set `localTestEnabled` to `false` to return the browser quiz to deterministic demo matching. Use fictional, non-identifying answers only.

The floating **Ask Teen Court** chat is also private-localhost only. Its separate `chatIntegration.localTestEnabled` switch is `true` by default and calls `/api/teen-court-chat` only from `localhost` or `127.0.0.1`. Set it to `false` to hide the chat and disable browser chat requests.

## Endpoint tests

With the server running, send only fictional, non-identifying content:

```sh
curl -X POST http://127.0.0.1:3000/api/match-role \
  -H 'Content-Type: application/json' \
  -d '{"answers":["lead","ask",null,"attorney","confidence","nerves"],"scenario":"I would want to understand how the choice affected others.","otherInterest":""}'

curl -X POST http://127.0.0.1:3000/api/teen-court-chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"What does the official page say jurors do?"}'
```

Do not test with a real student name, email address, phone number, case details, or other personal information. The chat endpoint answers only from the curated official reference in `teen-court-reference.js`; re-verify and update that file before relying on changed local program details.
