import { redirect } from 'next/navigation'

/** The link opens the members chart on the seat this invitation holds. */
export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  redirect(`/users?invite=${encodeURIComponent(token)}`)
}
