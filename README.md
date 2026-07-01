# ussd-pontmore

USSD-based Bitcoin agent registration and swap management system implementing the [Pontmore protocol](https://github.com/pontmore/protocol) over Nostr.

Agents dial in via USSD, register with a generated Nostr keypair, publish a valid PIP-00 `kind:30360` agent definition event, and manage incoming swap requests — all from a feature phone.

---

## Stack

- Node.js 18+ (ESM)
- Express — USSD webhook server
- nostr-tools v2 — event signing and relay publishing
- better-sqlite3 — agent store
- Africa's Talking — USSD gateway

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:
```
AT_USERNAME=sandbox
AT_API_KEY=<your Africa's Talking sandbox API key>
RELAY_URL=wss://relay.damus.io
PORT=3000
```

> Get your sandbox API key from [account.africastalking.com](https://account.africastalking.com) → Settings → API Key

### 3. Start the server

```bash
npm start
# or for development with auto-reload:
npm run dev
```

Server starts on `http://localhost:3000`. You should see:
```
[server] Pontmore USSD server running on port 3000
[server] POST http://localhost:3000/ussd
```

---

## Africa's Talking Sandbox Setup

### Expose local server with ngrok

Africa's Talking needs a public URL to reach your local server.

```bash
# Install ngrok if needed: https://ngrok.com/download
ngrok http 3000
```

Copy the HTTPS forwarding URL, e.g. `https://a1b2c3d4.ngrok.io`

### Configure USSD channel in AT sandbox

1. Log in at [account.africastalking.com](https://account.africastalking.com)
2. Go to **USSD** → **Create Channel**
3. Use service code `*384#` (or any available code)
4. Set **Callback URL** to: `https://a1b2c3d4.ngrok.io/ussd`
5. Click **Save**

---

## Testing with AT USSD Simulator

1. Go to [account.africastalking.com](https://account.africastalking.com) → **Launch Simulator**
2. Select your sandbox app
3. In the simulator, enter your test phone number (e.g. `+254712345678`)
4. Dial `*384#`
5. Follow the USSD prompts

> Tip: Open your server logs in parallel to watch Nostr publishing events.

---

## USSD Flow Reference

### New Agent Registration

```
*384#
→ CON Welcome to Pontmore
   1. Register as agent
   2. About

→ 1
→ CON Enter your name:

→ John
→ CON Choose payment method:
   1. M-Pesa
   2. Airtel Money

→ 1 (M-Pesa)
→ CON Enter your max liquidity in KES
   Example: 50000

→ 30000
→ END Registered! You are live on Pontmore.
   Verify at: nostr.band/<pubkey>
```

### Returning Agent

```
*384#
→ CON Welcome back John
   1. My Swaps
   2. Update Liquidity
   3. My Nostr ID

→ 1
→ CON 1 pending swap:
   1. Send KES 500 to 0712345678 (M-Pesa)

→ 1
→ CON Swap: KES 500 -> 0712345678 via M-Pesa
   1. Confirm payment sent
   2. Raise dispute
   3. Back

→ 1
→ END Confirmed. Bitcoin releasing to customer.
```

---

## Verifying on Nostr

### nostr.band (event search)

1. Go to [nostr.band](https://nostr.band)
2. Search for the agent's pubkey (shown in the END message at registration)
3. Look for a `kind:30360` event — this is the PIP-00 agent definition

### Pontmore portal

1. Go to [poc.pontmore.xyz](https://poc.pontmore.xyz)
2. The agent should appear in the agent directory after the kind:30360 event propagates (allow ~30 seconds)

---

## Verification Checklist

| Step | What to check | Where |
|------|---------------|-------|
| Agent registers | `kind:30360` event visible | nostr.band → search pubkey |
| Agent visible on Pontmore | Agent appears in directory | poc.pontmore.xyz |
| Returning agent sees swap | Mock swap listed in USSD | AT simulator |
| Agent confirms | `kind:7301` event with `state: payment_sent` | nostr.band → search pubkey |
| Both events on relay | Filter by pubkey | relay.damus.io explorer or nostr.band |

---

## Demo Script for Judges

### Step 1 — Register a new agent

1. Open the AT USSD simulator
2. Dial `*384#`
3. Select `1` (Register)
4. Enter name: `Demo Agent`
5. Select `1` (M-Pesa)
6. Enter liquidity: `50000`
7. **Note the pubkey shown in the END message**

Watch the server logs — you'll see:
```
[nostr] Published to wss://relay.damus.io
[nostr] Published to wss://relay.nostr.band
[nostr] Published to wss://nos.lol
[nostr] Agent registered. pubkey=<hex> eventId=<hex>
```

### Step 2 — Verify on Nostr

1. Go to `nostr.band/<pubkey>` (from the END message)
2. Find the `kind:30360` event in the agent's event list
3. Open it — confirm the content contains `"version":1`, `"fiat_currencies":["KES"]`, etc.

### Step 3 — View pending swap (returning agent)

1. Dial `*384#` again with the same phone number
2. Menu shows `Welcome back Demo Agent`
3. Select `1` (My Swaps)
4. You'll see the seeded mock swap: `Send KES 500 to 0712345678 (M-Pesa)`

### Step 4 — Confirm payment

1. Select `1` from the swap list
2. Review swap detail
3. Select `1` (Confirm payment sent)
4. `END Confirmed. Bitcoin releasing to customer.`

Watch logs:
```
[nostr] Swap confirmed. eventId=<hex> swapId=mock_...
```

### Step 5 — Verify kind:7301 on Nostr

1. Go back to `nostr.band/<pubkey>`
2. Find the new `kind:7301` event
3. Open it — confirm tags include `["state","payment_sent"]`

---

## Architecture

```
Africa's Talking USSD Gateway
        |
        | POST /ussd (phone, text, sessionId)
        v
   Express server (index.js)
        |
        +-- sessions.js  → parse USSD text into step
        +-- db.js        → SQLite agent store + mock swaps
        +-- pip00.js     → build kind:30360 event template
        +-- pip02.js     → build kind:7301 event template
        +-- nostr.js     → sign + publish to 3 relays
        |
        v
   Nostr Relays (Damus, nostr.band, nos.lol)
        |
        v
   poc.pontmore.xyz (discovers agents via kind:30360)
```

---

## File Structure

```
ussd-pontmore/
  index.js      ← Express server, POST /ussd handler
  nostr.js      ← generateKeypair, signAndPublish, fetchPendingSwaps
  db.js         ← SQLite: saveAgent, getAgent, mock swaps
  sessions.js   ← USSD session state machine
  menus.js      ← All CON/END menu strings
  pip00.js      ← Builds PIP-00 kind:30360 agent definition event
  pip02.js      ← Builds kind:7301 swap transition event
  .env.example
  README.md
  package.json
  pontmore.db   ← Created at runtime
```
