import BinaryLabPage from '../BinaryLabPage'

export const dynamic = 'force-dynamic'

export default function BinaryTextPage({
  searchParams,
}: {
  searchParams: Promise<{ src?: string; who?: string; member?: string; kind?: string; sort?: string; view?: string }>
}) {
  return <BinaryLabPage product="text" searchParams={searchParams} />
}
