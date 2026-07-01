import 'dotenv/config'
import express from 'express'
import { parseSession, extractRegistration, STEP } from './sessions.js'
import { getAgent, saveAgent, seedMockSwap, getPendingSwaps, markSwapConfirmed } from './db.js'
import { generateKeypair, signAndPublish } from './nostr.js'
import { buildAgentDefinitionEvent } from './pip00.js'
import { buildSwapTransition } from './pip02.js'
import * as menus from './menus.js'

const app = express()
app.use(express.urlencoded({ extended: false }))
app.use(express.json())
app.use((req, res, next) => { res.setHeader('Bypass-Tunnel-Reminder', 'true'); next() })

app.post('/ussd', async (req, res) => {
  const { sessionId, serviceCode, phoneNumber, text } = req.body

  console.log(`[ussd] ${phoneNumber} | session=${sessionId} | text="${text}"`)

  // Normalise phone: strip leading zeros / country code for consistency
  const phone = phoneNumber.trim()

  const agent = getAgent(phone)
  const { step, parts, swapIndex } = parseSession(text ?? '', agent)

  let response = ''

  try {
    switch (step) {
      case STEP.MAIN_MENU:
        response = agent
          ? menus.MAIN_MENU_RETURNING(agent.name)
          : menus.MAIN_MENU_NEW()
        break

      case STEP.ABOUT:
        response = menus.ABOUT()
        break

      // ── NEW AGENT REGISTRATION ──────────────────────────────────────────

      case STEP.NEW_ENTER_NAME:
        response = menus.REGISTER_ENTER_NAME()
        break

      case STEP.NEW_CHOOSE_PAY:
        response = menus.REGISTER_CHOOSE_PAYMENT()
        break

      case STEP.NEW_ENTER_LIQ:
        response = menus.REGISTER_ENTER_LIQUIDITY()
        break

      case STEP.NEW_COMPLETE: {
        const { name, paymentMethod, maxLiquidity } = extractRegistration(parts)

        if (!paymentMethod || isNaN(parseInt(maxLiquidity)) || parseInt(maxLiquidity) < 100) {
          response = menus.REGISTER_INVALID_LIQUIDITY()
          break
        }

        // Generate Nostr keypair
        const { sk, pk } = generateKeypair()

        // Build and publish PIP-00 kind:30360 event
        const eventTemplate = buildAgentDefinitionEvent(pk, { name, paymentMethod, maxLiquidity })
        const eventId = await signAndPublish(sk, eventTemplate)
        console.log(`[nostr] Agent registered. pubkey=${pk} eventId=${eventId}`)

        // Persist to SQLite
        saveAgent({ phone, name, paymentMethod, maxLiquidity, sk, pk })

        // Seed mock swap for demo
        seedMockSwap(pk)

        response = menus.REGISTER_SUCCESS(pk)
        break
      }

      // ── RETURNING AGENT ────────────────────────────────────────────────

      case STEP.RET_SWAPS_LIST: {
        const swaps = getPendingSwaps(agent.pk)
        if (swaps.length === 0) {
          response = menus.SWAPS_NONE()
        } else {
          response = menus.SWAPS_LIST(swaps)
        }
        break
      }

      case STEP.RET_SWAP_DETAIL: {
        const swaps = getPendingSwaps(agent.pk)
        const swap = swaps[swapIndex]
        if (!swap) {
          response = menus.INVALID_OPTION()
        } else {
          response = menus.SWAP_DETAIL(swap)
        }
        break
      }

      case STEP.RET_SWAP_CONFIRM: {
        const swaps = getPendingSwaps(agent.pk)
        const swap = swaps[swapIndex]
        if (!swap) {
          response = menus.INVALID_OPTION()
          break
        }

        // Publish PIP-02 kind:7301 transition event
        const eventTemplate = buildSwapTransition(agent.pk, swap.id, 'payment_sent')
        const eventId = await signAndPublish(agent.sk, eventTemplate)
        console.log(`[nostr] Swap confirmed. eventId=${eventId} swapId=${swap.id}`)

        markSwapConfirmed(swap.id)
        response = menus.SWAP_CONFIRMED()
        break
      }

      case STEP.RET_SWAP_DISPUTE: {
        const swaps = getPendingSwaps(agent.pk)
        const swap = swaps[swapIndex]
        if (!swap) {
          response = menus.INVALID_OPTION()
          break
        }
        const eventTemplate = buildSwapTransition(agent.pk, swap.id, 'disputed')
        await signAndPublish(agent.sk, eventTemplate)
        response = menus.SWAP_DISPUTED()
        break
      }

      case STEP.RET_UPDATE_LIQ:
        response = menus.UPDATE_LIQUIDITY_PROMPT()
        break

      case STEP.RET_UPDATE_DONE: {
        const newLiq = parts[1]
        if (isNaN(parseInt(newLiq)) || parseInt(newLiq) < 100) {
          response = menus.REGISTER_INVALID_LIQUIDITY()
          break
        }
        // Re-publish updated kind:30360
        const eventTemplate = buildAgentDefinitionEvent(agent.pk, {
          name: agent.name,
          paymentMethod: agent.payment_method,
          maxLiquidity: newLiq
        })
        await signAndPublish(agent.sk, eventTemplate)
        // Update DB
        saveAgent({
          phone,
          name: agent.name,
          paymentMethod: agent.payment_method,
          maxLiquidity: parseInt(newLiq),
          sk: agent.sk,
          pk: agent.pk
        })
        response = menus.UPDATE_LIQUIDITY_SUCCESS()
        break
      }

      case STEP.RET_NOSTR_ID:
        response = menus.NOSTR_ID(agent.pk)
        break

      case STEP.INVALID:
      default:
        response = menus.INVALID_OPTION()
        break
    }
  } catch (err) {
    console.error('[ussd] Handler error:', err)
    // Graceful degradation — don't crash the session
    response = `END An error occurred. Please try again.\nError: ${err.message}`
  }

  // Africa's Talking expects plain text response
  res.set('Content-Type', 'text/plain')
  res.send(response)
})

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'ussd-pontmore' })
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`[server] Pontmore USSD server running on port ${PORT}`)
  console.log(`[server] POST http://localhost:${PORT}/ussd`)
})
