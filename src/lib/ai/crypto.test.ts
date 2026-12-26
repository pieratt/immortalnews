/** @jest-environment node */

jest.mock('server-only', () => ({}), { virtual: true })

import {
  decryptCredential,
  decryptSecretString,
  encryptCredential,
  encryptSecretString,
} from './crypto'

describe('AI credential encryption', () => {
  const first = Buffer.alloc(32, 1).toString('base64')
  const second = Buffer.alloc(32, 2).toString('base64')

  beforeEach(() => {
    process.env.AI_CREDENTIAL_MASTER_KEYS = `v2:${second},v1:${first}`
    delete process.env.AI_CREDENTIAL_MASTER_KEY
  })

  it('round trips without retaining plaintext and uses the active key', () => {
    const encrypted = encryptCredential('sk-test-secret-1234')
    expect(encrypted.keyVersion).toBe('v2')
    expect(JSON.stringify(encrypted)).not.toContain('sk-test-secret-1234')
    expect(encrypted.lastFour).toBe('1234')
    expect(decryptCredential(encrypted)).toBe('sk-test-secret-1234')
  })

  it('decrypts credentials encrypted by an older rotation key', () => {
    process.env.AI_CREDENTIAL_MASTER_KEYS = `v1:${first}`
    const encrypted = encryptCredential('older-secret')
    process.env.AI_CREDENTIAL_MASTER_KEYS = `v2:${second},v1:${first}`
    expect(decryptCredential(encrypted)).toBe('older-secret')
  })

  it('encrypts OAuth token strings and reads legacy plaintext during migration', () => {
    const encrypted = encryptSecretString('spotify-token')
    expect(encrypted).not.toContain('spotify-token')
    expect(decryptSecretString(encrypted)).toBe('spotify-token')
    expect(decryptSecretString('legacy-token')).toBe('legacy-token')
  })

  it('uses a stable domain-separated encryption key in local development', () => {
    delete process.env.AI_CREDENTIAL_MASTER_KEYS
    delete process.env.AI_CREDENTIAL_MASTER_KEY
    process.env.DATABASE_URL = 'postgresql://local-development-database'
    const encrypted = encryptCredential('sk-local-secret')
    expect(encrypted.keyVersion).toBe('local-v1')
    expect(decryptCredential(encrypted)).toBe('sk-local-secret')
  })
})
