/**
 * USSD Session State Machine
 *
 * Africa's Talking sends the full accumulated input as `text`, with steps
 * separated by `*`. We derive the current step from the parts array.
 *
 * Registration flow (first digit = 1):
 *   ''            → main menu
 *   '1'           → enter name
 *   '1*John'      → choose payment method
 *   '1*John*1'    → enter max liquidity
 *   '1*John*1*N'  → complete registration
 *
 * Returning agent flow (first digit = 2 for swaps):
 *   ''            → main menu (returning)
 *   '1'           → swaps list
 *   '1*N'         → swap detail (Nth swap)
 *   '1*N*1'       → confirm payment sent
 *   '1*N*2'       → raise dispute
 *   '2'           → update liquidity prompt
 *   '2*N'         → update liquidity to N
 *   '3'           → show Nostr ID
 *
 * About (new user, first digit = 2):
 *   '2'           → about page
 */

export const STEP = {
  MAIN_MENU:         'MAIN_MENU',
  NEW_ENTER_NAME:    'NEW_ENTER_NAME',
  NEW_CHOOSE_PAY:    'NEW_CHOOSE_PAY',
  NEW_ENTER_LIQ:     'NEW_ENTER_LIQ',
  NEW_COMPLETE:      'NEW_COMPLETE',
  ABOUT:             'ABOUT',
  RET_SWAPS_LIST:    'RET_SWAPS_LIST',
  RET_SWAP_DETAIL:   'RET_SWAP_DETAIL',
  RET_SWAP_CONFIRM:  'RET_SWAP_CONFIRM',
  RET_SWAP_DISPUTE:  'RET_SWAP_DISPUTE',
  RET_UPDATE_LIQ:    'RET_UPDATE_LIQ',
  RET_UPDATE_DONE:   'RET_UPDATE_DONE',
  RET_NOSTR_ID:      'RET_NOSTR_ID',
  INVALID:           'INVALID',
}

/**
 * Parse the accumulated USSD text and return the current step + extracted values.
 * @param {string} text - Accumulated USSD input from Africa's Talking
 * @param {object|null} agent - Agent record from DB (null if new user)
 * @returns {{ step: string, parts: string[], swapIndex: number|null }}
 */
export function parseSession(text, agent) {
  const parts = text === '' ? [] : text.split('*')
  const isNew = !agent

  if (parts.length === 0) {
    return { step: STEP.MAIN_MENU, parts, swapIndex: null }
  }

  if (isNew) {
    // New user flow
    switch (parts.length) {
      case 1:
        if (parts[0] === '1') return { step: STEP.NEW_ENTER_NAME, parts, swapIndex: null }
        if (parts[0] === '2') return { step: STEP.ABOUT, parts, swapIndex: null }
        return { step: STEP.INVALID, parts, swapIndex: null }
      case 2:
        if (parts[0] === '1') return { step: STEP.NEW_CHOOSE_PAY, parts, swapIndex: null }
        return { step: STEP.INVALID, parts, swapIndex: null }
      case 3:
        if (parts[0] === '1') return { step: STEP.NEW_ENTER_LIQ, parts, swapIndex: null }
        return { step: STEP.INVALID, parts, swapIndex: null }
      case 4:
        if (parts[0] === '1') return { step: STEP.NEW_COMPLETE, parts, swapIndex: null }
        return { step: STEP.INVALID, parts, swapIndex: null }
      default:
        return { step: STEP.INVALID, parts, swapIndex: null }
    }
  } else {
    // Returning agent flow
    switch (parts.length) {
      case 1:
        if (parts[0] === '1') return { step: STEP.RET_SWAPS_LIST, parts, swapIndex: null }
        if (parts[0] === '2') return { step: STEP.RET_UPDATE_LIQ, parts, swapIndex: null }
        if (parts[0] === '3') return { step: STEP.RET_NOSTR_ID, parts, swapIndex: null }
        return { step: STEP.INVALID, parts, swapIndex: null }
      case 2:
        if (parts[0] === '1') {
          const idx = parseInt(parts[1]) - 1
          if (isNaN(idx) || idx < 0) return { step: STEP.INVALID, parts, swapIndex: null }
          return { step: STEP.RET_SWAP_DETAIL, parts, swapIndex: idx }
        }
        if (parts[0] === '2') return { step: STEP.RET_UPDATE_DONE, parts, swapIndex: null }
        return { step: STEP.INVALID, parts, swapIndex: null }
      case 3:
        if (parts[0] === '1') {
          const idx = parseInt(parts[1]) - 1
          if (parts[2] === '1') return { step: STEP.RET_SWAP_CONFIRM, parts, swapIndex: idx }
          if (parts[2] === '2') return { step: STEP.RET_SWAP_DISPUTE, parts, swapIndex: idx }
          if (parts[2] === '3') return { step: STEP.RET_SWAPS_LIST, parts, swapIndex: null }
          return { step: STEP.INVALID, parts, swapIndex: null }
        }
        return { step: STEP.INVALID, parts, swapIndex: null }
      default:
        return { step: STEP.INVALID, parts, swapIndex: null }
    }
  }
}

/**
 * Extract registration data from parts array.
 * parts = ['1', name, payChoice, liquidity]
 */
export function extractRegistration(parts) {
  const name = parts[1]
  const payChoice = parts[2]
  const maxLiquidity = parts[3]
  const paymentMethod = payChoice === '1' ? 'M-Pesa' : payChoice === '2' ? 'Airtel Money' : null
  return { name, paymentMethod, maxLiquidity }
}
