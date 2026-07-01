/**
 * All CON (continue) and END menu strings for USSD flow.
 * CON = session continues, END = session terminates.
 */

export const MAIN_MENU_NEW = () =>
  `CON Welcome to Pontmore
1. Register as agent
2. About`

export const MAIN_MENU_RETURNING = (name) =>
  `CON Welcome back ${name}
1. My Swaps
2. Update Liquidity
3. My Nostr ID`

export const ABOUT = () =>
  `END Pontmore is a peer-to-peer Bitcoin swap network built on Nostr.
Agents earn fees facilitating KES <-> BTC swaps.
Learn more: pontmore.xyz`

export const REGISTER_ENTER_NAME = () =>
  `CON Enter your name:`

export const REGISTER_CHOOSE_PAYMENT = () =>
  `CON Choose payment method:
1. M-Pesa
2. Airtel Money`

export const REGISTER_ENTER_LIQUIDITY = () =>
  `CON Enter your max liquidity in KES
Example: 50000`

export const REGISTER_SUCCESS = (pk) =>
  `END Registered! You are live on Pontmore.
Verify at: nostr.band/${pk}`

export const REGISTER_INVALID_LIQUIDITY = () =>
  `END Invalid amount. Please dial again and enter a number (e.g. 50000).`

export const SWAPS_NONE = () =>
  `END No pending swaps right now.
We will notify you when a swap comes in.`

export const SWAPS_LIST = (swaps) => {
  let menu = `CON ${swaps.length} pending swap${swaps.length > 1 ? 's' : ''}:\n`
  swaps.forEach((s, i) => {
    menu += `${i + 1}. Send KES ${s.amount_kes} to ${s.recipient} (${s.channel})\n`
  })
  return menu.trimEnd()
}

export const SWAP_DETAIL = (swap) =>
  `CON Swap: KES ${swap.amount_kes} -> ${swap.recipient} via ${swap.channel}
1. Confirm payment sent
2. Raise dispute
3. Back`

export const SWAP_CONFIRMED = () =>
  `END Confirmed. Bitcoin releasing to customer.`

export const SWAP_DISPUTED = () =>
  `END Dispute raised. Our team will review within 24 hours.`

export const NOSTR_ID = (pk) =>
  `END Your Nostr pubkey:
${pk}

Verify on: nostr.band/${pk}`

export const UPDATE_LIQUIDITY_PROMPT = () =>
  `CON Enter new max liquidity in KES:`

export const UPDATE_LIQUIDITY_SUCCESS = () =>
  `END Liquidity updated. Your profile is live on Pontmore.`

export const INVALID_OPTION = () =>
  `END Invalid option. Please dial again.`
