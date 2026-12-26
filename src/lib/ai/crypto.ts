import 'server-only'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto'

const ALGORITHM = 'aes-256-gcm'

type MasterKey = { version: string; key: Buffer }

function decodeKey(value: string) {
  const key = Buffer.from(value, 'base64')
  if (key.length !== 32) {
    throw new Error('AI credential master keys must be 32-byte base64 values')
  }
  return key
}

export function credentialMasterKeys(): MasterKey[] {
  const versioned = process.env.AI_CREDENTIAL_MASTER_KEYS
  if (versioned) {
    const keys = versioned.split(',').map(entry => {
      const separator = entry.indexOf(':')
      if (separator < 1) throw new Error('AI_CREDENTIAL_MASTER_KEYS must use version:base64 entries')
      return {
        version: entry.slice(0, separator).trim(),
        key: decodeKey(entry.slice(separator + 1).trim()),
      }
    })
    if (keys.length) return keys
  }

  const legacy = process.env.AI_CREDENTIAL_MASTER_KEY
  if (legacy) {
    return [{
      version: process.env.AI_CREDENTIAL_KEY_VERSION || 'v1',
      key: decodeKey(legacy),
    }]
  }

  // Local development still needs encrypted-at-rest credentials without
  // requiring every contributor to provision a second secret. Production
  // must always provide an independently rotatable credential master key.
  const developmentSeed = process.env.NEXTAUTH_SECRET || process.env.DATABASE_URL
  if (process.env.NODE_ENV !== 'production' && developmentSeed) {
    return [{
      version: 'local-v1',
      key: createHash('sha256')
        .update('wvrld:ai-credential-master-key:v1\0')
        .update(developmentSeed)
        .digest(),
    }]
  }
  throw new Error('AI credential encryption is not configured')
}

export function encryptCredential(plaintext: string) {
  const active = credentialMasterKeys()[0]
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGORITHM, active.key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return {
    encryptedPayload: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    keyVersion: active.version,
    fingerprint: createHash('sha256').update(plaintext).digest('hex').slice(0, 16),
    lastFour: plaintext.slice(-4),
  }
}

export function decryptCredential(value: {
  encryptedPayload: string
  iv: string
  authTag: string
  keyVersion: string
}) {
  const master = credentialMasterKeys().find(key => key.version === value.keyVersion)
  if (!master) throw new Error(`Unknown AI credential key version: ${value.keyVersion}`)
  const decipher = createDecipheriv(ALGORITHM, master.key, Buffer.from(value.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(value.authTag, 'base64'))
  return Buffer.concat([
    decipher.update(Buffer.from(value.encryptedPayload, 'base64')),
    decipher.final(),
  ]).toString('utf8')
}

export function encryptSecretString(plaintext: string) {
  const encrypted = encryptCredential(plaintext)
  return [
    'enc',
    encrypted.keyVersion,
    encrypted.iv,
    encrypted.authTag,
    encrypted.encryptedPayload,
  ].join(':')
}

export function decryptSecretString(value: string) {
  if (!value.startsWith('enc:')) return value
  const [prefix, keyVersion, iv, authTag, encryptedPayload] = value.split(':')
  if (prefix !== 'enc' || !keyVersion || !iv || !authTag || !encryptedPayload) {
    throw new Error('Malformed encrypted secret')
  }
  return decryptCredential({ keyVersion, iv, authTag, encryptedPayload })
}
