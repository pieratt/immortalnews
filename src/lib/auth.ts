import { PrismaAdapter } from '@auth/prisma-adapter'
import { prisma } from './prisma'
import type { NextAuthOptions } from 'next-auth'
import EmailProvider from 'next-auth/providers/email'
import { Resend } from 'resend'
import { isSandCreatorEmail } from './sandAllowlist'
import { isForumAllowlisted } from './forumAllowlist'
import { MEMBER_SESSION_MAX_AGE_SECONDS } from './acceptInvitation'
import { allowedAuthRedirect, magicLinkDeliveryUrl } from './authDomains'
import { CANONICAL_SITE_HOST, FORUM_NAME, isSandHost, PRODUCT_NAME, SAND_AUTH_EMAIL_FROM_DEFAULT } from './siteHosts'

// Addresses that may always be sent a sign-in link: BOOTSTRAP_EMAILS, comma-separated.
const BOOTSTRAP_MAGIC_LINK_EMAIL_ALLOWLIST = new Set([
  'visitor@wvrld.app',
  ...(process.env.BOOTSTRAP_EMAILS ?? '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean),
])
// Sent from wvrld.com, a domain Resend has verified. Set
// FORUM_AUTH_EMAIL_FROM once exploders.club is verified there.
const AUTH_EMAIL_FROM =
  process.env.FORUM_AUTH_EMAIL_FROM || `${FORUM_NAME} <login@${CANONICAL_SITE_HOST}>`
const SAND_EMAIL_FROM = process.env.SAND_AUTH_EMAIL_FROM || SAND_AUTH_EMAIL_FROM_DEFAULT

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

async function canSendMagicLink(email: string) {
  if (BOOTSTRAP_MAGIC_LINK_EMAIL_ALLOWLIST.has(email)) return true
  if (isSandCreatorEmail(email)) return true

  const existingMember = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  })
  if (existingMember) return true

  const invitation = await prisma.invitation.findFirst({
    where: { email, status: { in: ['pending', 'accepted'] } },
    select: { id: true },
  })
  if (invitation) return true

  // An address approved by hand in admin settings.
  return isForumAllowlisted('email', email)
}

export const authOptions: NextAuthOptions = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adapter: PrismaAdapter(prisma) as any,
  session: {
    strategy: 'database',
    maxAge: MEMBER_SESSION_MAX_AGE_SECONDS,
    // Each visit after a day pushes the expiry out by another full window.
    updateAge: 24 * 60 * 60,
  },
  pages: {
    signIn: '/login',
    verifyRequest: '/login',
  },
  callbacks: {
    async session({ session, user }) {
      if (session.user) {
        session.user.email = user.email
        ;(session.user as any).id = user.id
      }
      return session
    },
    async redirect({ url, baseUrl }) {
      return allowedAuthRedirect(url, baseUrl)
    },
  },
  providers: [
    EmailProvider({
      async sendVerificationRequest({ identifier, url }) {
        const email = normalizeEmail(identifier)
        if (!(await canSendMagicLink(email))) {
          console.log('Magic link blocked for non-member email:', email)
          throw new Error('Email is not invited')
        }

        try {
          const resendApiKey = process.env.RESEND_API_KEY
          const verificationUrl = magicLinkDeliveryUrl(url)
          const deliveryUrl = verificationUrl.toString()
          const host = verificationUrl.hostname
          const isSandLink = isSandHost(host)
          const brand = isSandLink ? PRODUCT_NAME : FORUM_NAME
          const from = isSandLink ? SAND_EMAIL_FROM : AUTH_EMAIL_FROM
          
          console.log('Sending magic link to:', email)
          if (process.env.NODE_ENV !== 'production') {
            console.log('Local magic link:', deliveryUrl)
          }
          
          if (!resendApiKey) {
            console.log('No RESEND_API_KEY - logging to console only')
            console.log('Magic link:', deliveryUrl)
            return
          }
          
          const resend = new Resend(resendApiKey)
          const result = await resend.emails.send({
            from,
            to: email,
            subject: `Your sign-in link for ${brand}`,
            text: `Sign in to ${brand}:\n\n${deliveryUrl}\n\nThis link expires in 30 minutes.`,
            html: `<p>Sign in to ${brand}:</p><p><a href="${deliveryUrl}">${deliveryUrl}</a></p><p><small>This link expires in 30 minutes.</small></p>`
          })
          if (result.error) throw new Error(result.error.message)
          
          console.log('Magic link sent via Resend:', result)
          
        } catch (e) {
          console.error('Failed to send magic link via Resend:', e)
          console.log('Fallback magic link for', identifier, '->', url)
          throw e
        }
      },
    }),
  ],
}
