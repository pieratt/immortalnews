/** @jest-environment node */

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { publicGenerationPrompt } from './artifactPrompts'
import {
  buildArtifactSystemPrompt,
  extractEditableDesign,
  extractEditablePageDesign,
  splitPersonaFromDesign,
} from './artifactGeneration'
import { SAND_ARTIFACT_AESTHETIC } from './makerAesthetic'

describe('public generation prompts', () => {
  it('applies Sand midnight black as the system-level object default', () => {
    const system = buildArtifactSystemPrompt(SAND_ARTIFACT_AESTHETIC, 'blank')
    expect(system).toContain('default visual identity unless the current request explicitly asks for something else')
    expect(system).toContain('page background #121212')
    expect(system).toContain('body text #f0f0f0')
  })

  it('prefers the maker-saved prompt over historical generation inputs', () => {
    const saved = '# Editable zine design\n\nUse a sparse black-and-white index.'
    const prompt = publicGenerationPrompt({
      type: 'zine',
      savedPrompt: saved,
      attemptPrompt: 'Old prompt',
      sourceUrls: ['https://example.com'],
    })
    expect(prompt).toBe(saved)
  })

  it('reconstructs a useful editable prompt for legacy link-dump zines', () => {
    const prompt = publicGenerationPrompt({
      type: 'zine',
      sourceComment: 'Weekend reading',
      sourceUrls: ['https://example.com/one', 'https://example.com/two'],
      generationMessage: 'Turn these links into a zine.',
    })
    expect(prompt).toContain('Build a zine from this link dump')
    expect(prompt).toContain('Weekend reading')
    expect(prompt).toContain('https://example.com/one')
    expect(prompt).toContain('https://example.com/two')
  })

  it('falls back to the visible generation message when no richer prompt exists', () => {
    const prompt = publicGenerationPrompt({
      type: 'zine',
      generationMessage: 'Make this feel like a handwritten field guide.',
    })
    expect(prompt).toContain('Make this feel like a handwritten field guide.')
    expect(prompt).not.toContain('Everything in this design section is yours to change')
  })

  it('wraps page prompts in the pre-served editable page design', () => {
    const prompt = publicGenerationPrompt({
      type: 'page',
      generationMessage: 'My reading list\n\nhttps://example.com/one\nhttps://example.com/two',
    })
    expect(prompt).toContain('# Editable page design')
    expect(prompt).not.toContain('## Persona')
    expect(prompt).not.toContain('frontend creative director')
    expect(prompt).not.toContain('Note to User')
    expect(prompt).toContain('Build one self-contained, shareable Surf')
    expect(prompt).toContain('floating charcoal player card')
    expect(prompt).toContain('Header, Player Card, Footer')
    expect(prompt).toContain('## Collection, title, and maker intent')
    expect(prompt).toContain('https://example.com/one')
    // Asset rules are enforced system-side, never surfaced in the recipe.
    expect(prompt).not.toContain('Asset rules (non-negotiable)')
    // The design is the whole public recipe — saved edits replace it outright.
    const saved = '# Editable page design\n\nOne giant marquee per link.'
    expect(publicGenerationPrompt({ type: 'page', savedPrompt: saved })).toBe(saved)
  })

  it('keeps Surf a closed collection without web-research spillover', () => {
    const system = buildArtifactSystemPrompt(SAND_ARTIFACT_AESTHETIC, 'page')
    expect(system).toContain('closed collection, not a research task')
    expect(system).toContain('exactly the numbered VERIFIED LINK ASSETS')
    expect(system).toContain('Never search for, infer, recommend, or add another link')
    expect(system).toContain('pure black')
    expect(system).toContain('off-white/lavender')
  })

  it('wraps legacy gallery topics in the editable gallery design', () => {
    const prompt = publicGenerationPrompt({
      type: 'gallery',
      savedPrompt: 'Jujutsu Kaisen',
    })
    expect(prompt).toContain('# Editable gallery design')
    expect(prompt).not.toContain('## Persona')
    expect(prompt).toContain('## Visual system')
    expect(prompt).toContain('Similar Keyword')
    expect(prompt).toContain('Similar Form')
    expect(prompt).toContain('## Topic, seed images, and maker intent')
    expect(prompt).toContain('Jujutsu Kaisen')
    expect(prompt).not.toContain('Asset rules (non-negotiable)')
  })

  it('refreshes an old factory design without losing its maker intent', () => {
    const prompt = publicGenerationPrompt({
      type: 'zine',
      attemptPrompt: `# Editable zine design

Old cover and back-cover instructions.

## Collection, title, and maker intent

Never Stop Climbing`,
      refreshDesign: true,
    })
    expect(prompt).toContain('Exactly one viewer unit per PAGE entry')
    expect(prompt).toContain('Pagination sits top left beneath the title')
    expect(prompt).toContain('No nested boxes anywhere')
    expect(prompt).toContain('Never Stop Climbing')
    expect(prompt).not.toContain('Old cover and back-cover instructions.')
  })

  it('wraps postcard prompts in the editable postcard design', () => {
    const prompt = publicGenerationPrompt({
      type: 'postcard',
      generationMessage: 'Weekend mix\n\nhttps://www.youtube.com/watch?v=1\nhttps://open.spotify.com/track/a',
    })
    expect(prompt).toContain('# Editable postcard design')
    expect(prompt).toContain('3:2')
    expect(prompt).toContain('600px')
    expect(prompt).toContain('## Collection, title, and maker intent')
    expect(prompt).toContain('https://www.youtube.com/watch?v=1')
    expect(prompt).not.toContain('Asset rules (non-negotiable)')
  })

  it('round-trips a page design through the master-prompt extraction', () => {
    const full = publicGenerationPrompt({
      type: 'page',
      generationMessage: 'My reading list\n\nhttps://example.com/one',
    })
    const design = extractEditablePageDesign(full)
    expect(design).toBeTruthy()
    expect(design).not.toContain('## Persona')
    expect(design).toContain('## Structure')
    expect(design).not.toContain('# Editable page design')
    expect(design).not.toContain('## Collection, title, and maker intent')

    const { rest } = splitPersonaFromDesign(design!)
    expect(rest).toContain('## Structure')
    expect(rest).not.toContain('## Persona')
  })

  it('round-trips a gallery design through the master-prompt extraction', () => {
    const full = publicGenerationPrompt({
      type: 'gallery',
      generationMessage: 'christian esoteric symbols from the future, please',
    })
    const design = extractEditableDesign(full)
    expect(design).toBeTruthy()
    expect(design).not.toContain('## Persona')
    expect(design).toContain('## Structure')
    expect(design).toContain('16px corner radius')
    expect(design).not.toContain('# Editable gallery design')
    expect(design).not.toContain('## Topic, seed images, and maker intent')
    expect(design).not.toContain('christian esoteric symbols')

    const { rest } = splitPersonaFromDesign(design!)
    expect(rest).toContain('## Visual system')
    expect(rest).not.toContain('## Persona')

    const refreshed = publicGenerationPrompt({
      type: 'gallery',
      attemptPrompt: full,
      refreshDesign: true,
    })
    expect(refreshed).toContain('christian esoteric symbols from the future, please')
    expect(refreshed).toContain('16px corner radius')
  })

  it('propagates an Update-master design change to a different gallery on Revert', () => {
    const galleryPath = resolve(process.cwd(), 'prompts/gallery.md')
    const backup = readFileSync(galleryPath, 'utf8')

    try {
      const objectA = publicGenerationPrompt({
        type: 'gallery',
        generationMessage: 'Object A topic about cats',
      })
      expect(objectA).toContain('300px tall')
      const editedA = objectA.replace('300px tall', '777px tall CROSS_OBJECT_MARKER')
      const design = extractEditableDesign(editedA)
      expect(design).toContain('CROSS_OBJECT_MARKER')
      const { rest } = splitPersonaFromDesign(design!)

      // Object B still carries an older baked X-ray (the pre-promote design).
      const objectBOld = publicGenerationPrompt({
        type: 'gallery',
        generationMessage: 'Object B topic about dogs',
      })
      expect(objectBOld).toContain('300px tall')
      expect(objectBOld).not.toContain('CROSS_OBJECT_MARKER')

      // Promote A's design (same write shape as /api/artifacts/master-prompt).
      writeFileSync(galleryPath, `# Gallery\n\n${rest.trim()}\n`, 'utf8')
      const revertedB = publicGenerationPrompt({
        type: 'gallery',
        attemptPrompt: objectBOld,
        refreshDesign: true,
      })
      expect(revertedB).toContain('CROSS_OBJECT_MARKER')
      expect(revertedB).toContain('Object B topic about dogs')
      expect(revertedB).not.toContain('Object A topic about cats')
      expect(revertedB).not.toContain('300px tall')
    } finally {
      writeFileSync(galleryPath, backup, 'utf8')
    }
  })

  it('wraps article prompts in an editable design with maker-controlled copy lengths', () => {
    const prompt = publicGenerationPrompt({
      type: 'research',
      generationMessage: 'Research this person on the web and write a Primer presenting the findings with direct source links and clear uncertainty.\n\nPaul Graham',
    })
    expect(prompt).toContain('# Editable article design')
    expect(prompt).not.toContain('Everything in this design section is yours to change')
    expect(prompt).toContain('## Content structure')
    expect(prompt).toContain('## Subject and maker intent')
    expect(prompt).toContain('Paul Graham')
    // Research integrity stays system-side, not in the editable X-ray.
    expect(prompt).not.toContain('Asset rules (non-negotiable)')
    expect(prompt).not.toContain('do not dox')

    const design = extractEditableDesign(prompt)
    expect(design).toBeTruthy()
    expect(design).toContain('## Content structure')
    expect(design).toContain('Paragraph synthesis')
    expect(design).not.toContain('Paul Graham')
    expect(design).not.toContain('## Persona')

    const refreshed = publicGenerationPrompt({
      type: 'research',
      attemptPrompt: prompt,
      refreshDesign: true,
    })
    expect(refreshed).toContain('Paul Graham')
    expect(refreshed).toContain('## Content structure')
  })
})
