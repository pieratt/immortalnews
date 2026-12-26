import {
  buildEditableArticlePrompt,
  buildEditableGalleryPrompt,
  buildEditablePagePrompt,
  buildEditablePostcardPrompt,
  buildEditableScrollPrompt,
  buildEditableZinePrompt,
} from './artifactGeneration'

function wrapEditablePrompt(
  type: string,
  prompt: string,
  refreshDesign?: boolean,
) {
  if (type === 'zine') return buildEditableZinePrompt(prompt, { refreshDesign })
  if (type === 'page') return buildEditablePagePrompt(prompt, { refreshDesign })
  if (type === 'scroll') return buildEditableScrollPrompt(prompt, { refreshDesign })
  if (type === 'postcard') return buildEditablePostcardPrompt(prompt, { refreshDesign })
  if (type === 'gallery') return buildEditableGalleryPrompt(prompt, { refreshDesign })
  if (type === 'research') return buildEditableArticlePrompt(prompt, { refreshDesign })
  return null
}

export function publicGenerationPrompt(args: {
  type: string
  savedPrompt?: string | null
  attemptPrompt?: string | null
  sourceComment?: string | null
  sourceUrls?: string[]
  generationMessage?: string | null
  openingText?: string | null
  refreshDesign?: boolean
}) {
  const sourceUrls = (args.sourceUrls || []).filter(Boolean)
  const isLinkCollection = args.type === 'zine'
    || args.type === 'page'
    || args.type === 'scroll'
    || args.type === 'postcard'
  const reconstructed = isLinkCollection && sourceUrls.length
    ? [
        // Legacy zines were factory-built from this exact sentence; keep the
        // reconstruction faithful. Pages need no preamble — the editable
        // design already opens with the build instruction.
        args.type === 'zine'
          ? 'Build a zine from this link dump: one carousel walk through every URL, in the order pasted. Keep refining the layout and voice to fit this specific collection.'
          : '',
        (args.sourceComment || '').trim(),
        ...sourceUrls,
      ].filter(Boolean).join('\n\n')
    : ''

  // Prefer the maker-saved X-ray, then older generation inputs. refreshDesign
  // rebuilds the factory design around whatever subject/intent that source has.
  const source = (
    args.savedPrompt?.trim()
    || args.attemptPrompt?.trim()
    || reconstructed
    || args.generationMessage?.trim()
    || args.openingText?.trim()
    || ''
  )
  if (!source) return source

  const wrapped = wrapEditablePrompt(args.type, source, args.refreshDesign)
  if (wrapped !== null) return wrapped
  return source
}
