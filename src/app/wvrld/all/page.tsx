import { redirect } from 'next/navigation'

/** Old slug. The mixed mosaic lives at /latest. */
export default function AllRedirect() {
  redirect('/latest')
}
