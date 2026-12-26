/** @jest-environment node */

jest.mock('server-only', () => ({}), { virtual: true })

import { generateFalImage, validateFalApiKey } from './fal'

describe('validateFalApiKey', () => {
  const originalFetch = global.fetch

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('accepts a 200 from the models list', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
    }) as unknown as typeof fetch
    await expect(validateFalApiKey('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee:secret')).resolves.toBeUndefined()
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.fal.ai/v1/models?limit=1',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Key aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee:secret',
        }),
      }),
    )
  })

  it('maps 401 to credential_invalid', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
    }) as unknown as typeof fetch
    await expect(validateFalApiKey('bad-key')).rejects.toMatchObject({
      code: 'credential_invalid',
      status: 401,
    })
  })
})

describe('generateFalImage', () => {
  const originalFetch = global.fetch

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('calls Nano Banana 2 at 3:2', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ images: [{ url: 'https://fal.media/x.jpg', content_type: 'image/jpeg' }] }),
    }) as unknown as typeof fetch
    const image = await generateFalImage({ apiKey: 'fal-key', prompt: 'motel carpet' })
    expect(image.url).toBe('https://fal.media/x.jpg')
    expect(global.fetch).toHaveBeenCalledWith(
      'https://fal.run/fal-ai/nano-banana-2',
      expect.objectContaining({
        body: expect.stringContaining('"aspect_ratio":"3:2"'),
      }),
    )
  })
})
