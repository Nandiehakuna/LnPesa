/**
 * PIP-00: Agent Definition Event (kind:30360)
 * https://github.com/pontmore/protocol
 */

export function buildAgentDefinitionEvent(pubkey, { name, paymentMethod, maxLiquidity }) {
  const content = JSON.stringify({
    version: 1,
    name: name,
    about: `Pontmore agent registered via USSD. Accepts ${paymentMethod} in Kenya.`,
    capabilities: {
      swap_types: ["fiat_to_bitcoin", "bitcoin_to_fiat"],
      fiat_currencies: ["KES"],
      payment_channels: [paymentMethod.toLowerCase().replace(/-/g, "_").replace(/ /g, "_")],
      settlement_networks: ["lightning"],
      regions: ["KE"],
      limits: {
        min: 100,
        max: parseInt(maxLiquidity)
      }
    },
    pricing_policy: {
      type: "margin",
      margin_percent: 1.5
    },
    escrow: null,
    updated_at: Math.floor(Date.now() / 1000)
  })

  return {
    kind: 30360,
    pubkey,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['d', 'agent'],
      ['t', 'agent'],
      ['relay', 'wss://relay.damus.io'],
      ['relay', 'wss://relay.nostr.band'],
      ['relay', 'wss://nos.lol'],
      ['f', 'KES'],
    ],
    content
  }
}
