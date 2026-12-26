import { readFileSync } from 'node:fs'
import { stdin as input } from 'node:process'
import { prisma } from '../src/lib/prisma'
import { ensureMemberProfile } from '../src/lib/memberProfiles'

function parseEmails(text: string) {
  const matches = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []
  return Array.from(new Set(matches.map(email => email.trim().toLowerCase())))
}

async function readStdin() {
  const chunks: Buffer[] = []
  for await (const chunk of input) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function main() {
  const sourcePath = process.argv[2]
  const raw = sourcePath ? readFileSync(sourcePath, 'utf8') : await readStdin()
  const emails = parseEmails(raw)

  if (emails.length === 0) {
    throw new Error('No email addresses found.')
  }

  for (const email of emails) {
    const user = await prisma.user.upsert({
      where: { email },
      create: { email, role: 'member' },
      update: {},
      include: { profile: { select: { id: true, username: true } } },
    })
    const profile = await ensureMemberProfile(user)
    console.log(`${email} -> @${profile.username || profile.id}`)
  }

  console.log(`Prefilled ${emails.length} member${emails.length === 1 ? '' : 's'}.`)
}

main()
  .catch(error => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
