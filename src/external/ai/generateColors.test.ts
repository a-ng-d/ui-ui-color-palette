import { afterEach, describe, expect, it, vi } from 'vitest'
import generateColors from './generateColors'

const color = { name: 'Blue', hex: '#0000FF', rgb: { r: 0, g: 0, b: 255 } }
const palette = {
  primary: color,
  text: color,
  success: color,
  warning: color,
  alert: color,
}

afterEach(() => vi.unstubAllGlobals())

describe('generateColors', () => {
  it('separates the palette from the tokens consumed', async () => {
    const usage = { promptTokens: 40, completionTokens: 300 }
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ ...palette, usage }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await generateColors('https://api.test/v1', 'ocean')).toEqual({
      palette,
      usage,
    })
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.test/v1/generate-colors-from-prompts'
    )
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      prompt: 'ocean',
      origin: 'APP',
    })
  })

  it('throws when the API refuses the request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{}', { status: 429 }))
    )

    await expect(generateColors('https://api.test/v1', 'x')).rejects.toThrow(
      '429'
    )
  })
})
