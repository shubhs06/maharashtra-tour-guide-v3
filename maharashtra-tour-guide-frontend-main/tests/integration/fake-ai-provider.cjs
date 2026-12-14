// Stand-in for the AI provider, for integration tests ONLY. Start the backend with:
//   ANTHROPIC_API_KEY=sk-fake NODE_OPTIONS="--require /path/to/fake-ai-provider.cjs" node server.js
// Only requests to api.anthropic.com are answered here (any content containing BUYPHONES is "flagged"); everything else is untouched.
const realFetch = global.fetch
global.fetch = async (url, options) => {
  if (!String(url).startsWith('https://api.anthropic.com/')) return realFetch(url, options)
  const body = JSON.parse(options.body)
  const text = body.messages[0].content
  const flagged = text.includes('BUYPHONES')
  const verdict = flagged
    ? { flag: true, category: 'not_tourism', confidence: 0.93, reason: 'Advertises phones, not tourism.' }
    : { flag: false, category: 'ok', confidence: 0.97, reason: 'A normal tourism itinerary.' }
  return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: JSON.stringify(verdict) }] }) }
}
