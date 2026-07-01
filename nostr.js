import { generateSecretKey, getPublicKey, finalizeEvent } from 'nostr-tools'
import WebSocket from 'ws'

// Polyfill WebSocket for nostr-tools in Node.js
if (typeof globalThis.WebSocket === 'undefined') {
  globalThis.WebSocket = WebSocket
}

const RELAYS = [
  'wss://relay.damus.io',
  'wss://relay.nostr.band',
  'wss://nos.lol',
]

export function generateKeypair() {
  const sk = generateSecretKey()
  const pk = getPublicKey(sk)
  return { sk: Buffer.from(sk).toString('hex'), pk }
}

/**
 * Publish a signed event to a single relay.
 * Returns a promise that resolves to 'ok' or rejects on failure.
 */
function publishToRelay(relayUrl, signedEvent) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(relayUrl)
    const timeout = setTimeout(() => {
      ws.close()
      reject(new Error(`Timeout connecting to ${relayUrl}`))
    }, 8000)

    ws.on('open', () => {
      ws.send(JSON.stringify(['EVENT', signedEvent]))
    })

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString())
        // ["OK", eventId, true/false, message]
        if (msg[0] === 'OK' && msg[1] === signedEvent.id) {
          clearTimeout(timeout)
          ws.close()
          if (msg[2] === true) {
            resolve('ok')
          } else {
            reject(new Error(`Relay ${relayUrl} rejected: ${msg[3]}`))
          }
        }
      } catch (_) {}
    })

    ws.on('error', (err) => {
      clearTimeout(timeout)
      reject(err)
    })
  })
}

/**
 * Sign an event template and publish to all three Pontmore relays.
 * Returns the signed event ID. Failures on individual relays are logged
 * but do not throw — at least one success is sufficient for the demo.
 */
export async function signAndPublish(skHex, eventTemplate) {
  const sk = Buffer.from(skHex, 'hex')
  const signed = finalizeEvent(eventTemplate, sk)

  const results = await Promise.allSettled(
    RELAYS.map(url => publishToRelay(url, signed))
  )

  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      console.log(`[nostr] Published to ${RELAYS[i]}`)
    } else {
      console.warn(`[nostr] Failed ${RELAYS[i]}: ${r.reason?.message}`)
    }
  })

  const anySuccess = results.some(r => r.status === 'fulfilled')
  if (!anySuccess) {
    // Log but don't crash — MVP should still complete registration
    console.error('[nostr] All relays failed. Event ID:', signed.id)
  }

  return signed.id
}

/**
 * Fetch pending kind:7300 swap events from relay for a given agent pubkey.
 * In MVP this is not used directly — mock swaps come from SQLite.
 * Kept here for completeness / future use.
 */
export async function fetchPendingSwaps(agentPk) {
  return new Promise((resolve) => {
    const ws = new WebSocket(RELAYS[0])
    const events = []
    const subId = 'swaps_' + Date.now()

    const timeout = setTimeout(() => {
      ws.close()
      resolve(events)
    }, 5000)

    ws.on('open', () => {
      ws.send(JSON.stringify([
        'REQ', subId,
        { kinds: [7300], '#p': [agentPk], limit: 10 }
      ]))
    })

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString())
        if (msg[0] === 'EVENT' && msg[1] === subId) {
          events.push(msg[2])
        } else if (msg[0] === 'EOSE') {
          clearTimeout(timeout)
          ws.close()
          resolve(events)
        }
      } catch (_) {}
    })

    ws.on('error', () => {
      clearTimeout(timeout)
      resolve(events)
    })
  })
}
