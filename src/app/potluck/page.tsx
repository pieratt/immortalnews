import { loadPotluckViewer, loadPotlucksOf } from '@/lib/potluck'
import PotluckStart from './PotluckStart'

/** `/potluck` — pick a kind of list, get a link to post. */
export default async function PotluckHome() {
  const viewer = await loadPotluckViewer()
  const potlucks = viewer ? await loadPotlucksOf(viewer.id) : []
  return <PotluckStart viewer={viewer ? { handle: viewer.handle, name: viewer.name } : null} potlucks={potlucks} />
}
