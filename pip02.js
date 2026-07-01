/**
 * PIP-02: Swap Transition Event (kind:7301)
 * Valid states: payment_sent, payment_confirmed, disputed, completed
 */

export function buildSwapTransition(pubkey, swapEventId, state) {
  return {
    kind: 7301,
    pubkey,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['e', swapEventId],
      ['state', state],
    ],
    content: ''
  }
}
