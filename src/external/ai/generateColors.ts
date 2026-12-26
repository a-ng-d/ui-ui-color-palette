import { AiColorPalette, AiUsage } from './types'

// Characters of the agent instructions sent with the prompt (≈ 445 tokens),
// for estimates
export const PROMPT_OVERHEAD_CHARS = 1780
export const MAX_PROMPT_LENGTH = 2000

// Slightly above the API own timeout, so that its error comes first
const REQUEST_TIMEOUT_MS = 65000

const generateColors = async (
  apiUrl: string,
  prompt: string
): Promise<{ palette: AiColorPalette; usage: AiUsage }> => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(`${apiUrl}/generate-colors-from-prompts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, origin: 'APP' }),
      signal: controller.signal,
    })

    if (!response.ok)
      throw new Error(`AI color generation failed (${response.status})`)

    const { usage, ...palette } = (await response.json()) as AiColorPalette & {
      usage?: AiUsage
    }

    return {
      palette,
      usage: {
        promptTokens: usage?.promptTokens ?? 0,
        completionTokens: usage?.completionTokens ?? 0,
      },
    }
  } finally {
    clearTimeout(timer)
  }
}

export default generateColors
