import { hasSandAccess } from './sandAccessCore'
import { prisma } from './prisma'
import { SAND_CREATOR_EMAIL_ALLOWLIST } from './sandAllowlist'

jest.mock('./prisma', () => ({
  prisma: {
    invitation: {
      findFirst: jest.fn(),
    },
  },
}))

const findInvitation = prisma.invitation.findFirst as jest.Mock

describe('hasSandAccess', () => {
  beforeEach(() => {
    findInvitation.mockReset()
  })

  it('allows site admins regardless of email', async () => {
    await expect(hasSandAccess({
      id: 'u1',
      email: null,
      role: 'owner',
      profile: { slug: 'someone' },
    })).resolves.toBe(true)
    expect(findInvitation).not.toHaveBeenCalled()
  })

  it('allows magic-link allowlist emails', async () => {
    // The list comes from BOOTSTRAP_EMAILS; here one address is put on it by hand.
    SAND_CREATOR_EMAIL_ALLOWLIST.add('person2@example.com')
    await expect(hasSandAccess({
      id: 'u2',
      email: 'person2@example.com',
      role: 'member',
      profile: { slug: 'ben' },
    })).resolves.toBe(true)
    expect(findInvitation).not.toHaveBeenCalled()
  })

  it('allows accepted invitation emails', async () => {
    findInvitation.mockResolvedValue({ id: 1 })
    await expect(hasSandAccess({
      id: 'u3',
      email: 'invited@example.com',
      role: 'member',
      profile: { slug: 'invited' },
    })).resolves.toBe(true)
  })

  it('rejects guest accounts and strangers', async () => {
    findInvitation.mockResolvedValue(null)
    await expect(hasSandAccess({
      id: 'maker_guest',
      email: null,
      role: 'member',
      profile: { slug: 'guest' },
    })).resolves.toBe(false)
    await expect(hasSandAccess({
      id: 'u4',
      email: 'stranger@example.com',
      role: 'member',
      profile: { slug: 'stranger' },
    })).resolves.toBe(false)
  })
})
