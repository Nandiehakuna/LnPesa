import Database from 'better-sqlite3'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_PATH = path.join(__dirname, 'pontmore.db')

const db = new Database(DB_PATH)

// Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS agents (
    phone       TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    max_liquidity  INTEGER NOT NULL,
    sk          TEXT NOT NULL,
    pk          TEXT NOT NULL,
    registered_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mock_swaps (
    id          TEXT PRIMARY KEY,
    agent_pk    TEXT NOT NULL,
    amount_kes  INTEGER NOT NULL,
    recipient   TEXT NOT NULL,
    channel     TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'pending',
    created_at  INTEGER NOT NULL
  );
`)

export function saveAgent({ phone, name, paymentMethod, maxLiquidity, sk, pk }) {
  const stmt = db.prepare(`
    INSERT INTO agents (phone, name, payment_method, max_liquidity, sk, pk, registered_at)
    VALUES (@phone, @name, @paymentMethod, @maxLiquidity, @sk, @pk, @registeredAt)
    ON CONFLICT(phone) DO UPDATE SET
      name = @name,
      payment_method = @paymentMethod,
      max_liquidity = @maxLiquidity,
      sk = @sk,
      pk = @pk,
      registered_at = @registeredAt
  `)
  stmt.run({
    phone,
    name,
    paymentMethod,
    maxLiquidity: parseInt(maxLiquidity),
    sk,
    pk,
    registeredAt: Math.floor(Date.now() / 1000)
  })
}

export function getAgent(phone) {
  return db.prepare('SELECT * FROM agents WHERE phone = ?').get(phone)
}

/**
 * Seed a mock pending swap for a given agent pubkey (for demo purposes).
 * Only seeds once per agent.
 */
export function seedMockSwap(agentPk) {
  const existing = db.prepare('SELECT id FROM mock_swaps WHERE agent_pk = ?').get(agentPk)
  if (existing) return

  const mockId = 'mock_' + agentPk.slice(0, 16) + '_' + Date.now()
  db.prepare(`
    INSERT INTO mock_swaps (id, agent_pk, amount_kes, recipient, channel, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?)
  `).run(mockId, agentPk, 500, '0712345678', 'M-Pesa', Math.floor(Date.now() / 1000))
}

export function getPendingSwaps(agentPk) {
  return db.prepare(`
    SELECT * FROM mock_swaps WHERE agent_pk = ? AND status = 'pending'
  `).all(agentPk)
}

export function markSwapConfirmed(swapId) {
  db.prepare(`UPDATE mock_swaps SET status = 'confirmed' WHERE id = ?`).run(swapId)
}

export default db
