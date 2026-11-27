# Smart Reply

A local Gmail assistant that uses Groq's OpenAI-compatible Responses API to generate replies to new inbox messages and compose new emails from your instructions. Inbox monitoring runs only after you start it in the app. Replies are sent automatically while monitoring is active; new emails you compose still require your explicit send action.

## Requirements

- Node.js 20 or newer
- A Google OAuth 2.0 client
- A Groq API key

## Setup

1. In Google Cloud Console, create or select a project, enable the Gmail API, and configure the OAuth consent screen.
2. Create an OAuth client ID for a **Web application**. Add `http://localhost:3000/auth/google/callback` as an authorized redirect URI. For personal use, add your Google account as a test user if the consent screen is in testing mode.
3. Copy `.env.example` to `.env` and set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GROQ_API_KEY`. Gmail API use is subject to Google's quota and OAuth policies; Groq usage is subject to your Groq plan.
4. Install dependencies and start the app:

   ```sh
   npm install
   npm run dev
   ```

5. Open `http://localhost:5173`, connect Gmail, and start monitoring. Stop monitoring whenever you want the app to stop checking for new mail.

The OAuth request asks only for Gmail read and send permissions. Credentials and OAuth tokens are held in memory by the local server and are not written to disk. They are cleared when the server exits, so reconnect after restarting it. Drafts are also held in memory.

## Behavior and limitations

- While active, the app checks unread messages in the Gmail inbox every 15 seconds. Messages received before monitoring starts are ignored.
- While monitoring is active, each eligible unread inbox message gets one Groq-generated reply that the app sends automatically. Stop monitoring to pause checks and automatic replies. A send already in progress when you stop may still complete.
- Mailing-list, bulk, auto-submitted, and common no-reply messages are skipped to reduce automated reply loops.
- Use **Write a new email** to generate a separate email draft. Review and explicitly send it; composing doesn't require inbox monitoring.
- If an automatic reply fails, the app marks it as failed and does not retry automatically, to avoid accidentally sending duplicates.
- The app binds to `127.0.0.1`; it is designed for local use, not public deployment.
- The default model is `openai/gpt-oss-20b`. Use `GROQ_MODEL` to select another model available to your Groq account. Groq Responses API usage and model availability are subject to your account plan.
