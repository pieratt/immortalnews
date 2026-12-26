import { NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { listForumMembers } from '@/lib/forumMembers'
import { touchForumPresence } from '@/lib/forumPulse'

/** The roll: every member, with when each was last around. Members only. */
export async function GET() {
  const user = await getArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  await touchForumPresence(user.id)
  return NextResponse.json({ members: await listForumMembers() })
}
