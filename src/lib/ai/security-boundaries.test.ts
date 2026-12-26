/** @jest-environment node */

import { readFileSync } from 'fs'
import { resolve } from 'path'

const root = resolve(__dirname, '../../..')

function source(path: string) {
  return readFileSync(resolve(root, path), 'utf8')
}

describe('generated-content and credential boundaries', () => {
  it('never grants generated Sand frames same-origin privileges', () => {
    const files = [
      'src/app/sand/ObjectPreview.tsx',
      'src/app/sand/[handle]/[slug]/page.tsx',
      'src/app/make/ArtifactStudio.tsx',
    ]
    for (const file of files) {
      expect(source(file)).not.toContain('allow-same-origin')
    }
  })

  it('keeps provider SDK imports inside the AI gateway', () => {
    const files = [
      'src/app/api/artifacts/[artifactId]/chat/route.ts',
      'src/app/api/artifacts/[artifactId]/generate/route.ts',
      'src/lib/makerPersonalityAI.ts',
    ]
    for (const file of files) {
      expect(source(file)).not.toMatch(/from ['"](?:openai|@anthropic-ai\/sdk)['"]/)
    }
  })

  it('removes browser API-key persistence from the maker studio', () => {
    const studio = source('src/app/make/ArtifactStudio.tsx')
    expect(studio).not.toContain('wvrld-maker-key')
    expect(studio).not.toContain('sessionStorage.setItem(`wvrld-maker-key')
  })

  it('creates the encrypted credential and generation-attempt migration', () => {
    const migration = source('prisma/migrations/add_secure_byok_generation/migration.sql')
    expect(migration).toContain('CREATE TABLE "AIProviderCredential"')
    expect(migration).toContain('CREATE TABLE "AIProviderPreference"')
    expect(migration).toContain('CREATE TABLE "ArtifactGenerationAttempt"')
    expect(migration).toContain('ArtifactGenerationAttempt_userId_idempotencyKey_key')
  })

  it('returns credential metadata without encrypted material', () => {
    const route = source('src/app/api/ai/credentials/route.ts')
    const metadataBody = route.match(/function metadata[\s\S]+?\n}/)?.[0] || ''
    expect(metadataBody).toContain('lastFour')
    expect(metadataBody).toContain('validatedAt')
    expect(metadataBody).not.toContain('encryptedPayload')
    expect(metadataBody).not.toContain('authTag')
    expect(metadataBody).not.toContain('iv:')
  })

  it('logs only safe generation metadata rather than provider errors or prompts', () => {
    const chat = source('src/app/api/artifacts/[artifactId]/chat/route.ts')
    const generation = source('src/app/api/artifacts/[artifactId]/generate/route.ts')
    expect(chat).not.toMatch(/console\.error\([^)]*,\s*error\s*\)/)
    expect(chat).not.toMatch(/console\.error\([^)]*prompt/)
    expect(chat).toContain("code: gatewayError?.code || 'provider_unavailable'")
    expect(generation).toContain("code: gatewayError?.code || 'provider_unavailable'")
    expect(generation).toContain("console.error('Artifact generation failed', {")
  })

  it('keeps prompt-only zine rebuilds out of public chat history', () => {
    const editor = source('src/app/sand/ZinePromptEditor.tsx')
    const generation = source('src/app/api/artifacts/[artifactId]/generate/route.ts')
    expect(editor).toContain('recordConversation: false')
    expect(editor).toContain('persistPrompt: false')
    expect(editor).toContain('designAuthority: true')
    expect(generation).toContain('const recordConversation = body.recordConversation !== false')
    expect(generation).toContain('const designAuthority = body.designAuthority === true')
    expect(generation).toContain('const persistPrompt = body.persistPrompt !== false')
    expect(generation).toContain('const message = recordConversation')
    expect(generation).toContain('if (persistPrompt)')
  })

  it('sources Player/Scroll collections from maker ask URLs only (closed by default)', () => {
    const generation = source('src/app/api/artifacts/[artifactId]/generate/route.ts')
    expect(generation).toContain('wantsCollectionResearch')
    expect(generation).toContain('extractCollectionUrlsFromHtml')
    expect(generation).toContain('zineLinkAssets(collectionLinkUrls, assetCache)')
    // Presentation rebuilds fall back to the current HTML playlist, then the
    // latest user dump — never the design scaffold or OG/bio expansion.
    expect(generation).toContain('extractCollectionUrlsFromHtml(artifact.currentRevision.source')
    expect(generation).toContain('CLOSED COLLECTION')
  })

  it('opens object pages as a coordinated workspace with a full-page object mode', () => {
    const workspace = source('src/app/sand/ObjectWorkspace.tsx')
    const header = source('src/app/sand/PaneHeader.tsx')
    const page = source('src/app/sand/[handle]/[slug]/page.tsx')
    const styles = source('src/app/sand/sand.css')
    expect(workspace).toContain('const [objectOpen, setObjectOpen] = useState(true)')
    expect(workspace).toContain('closeLabel="Close object panel"')
    expect(workspace).toContain("'Close prompt panel'")
    expect(workspace).toContain('Expand chat view')
    expect(workspace).toContain('Expand prompt view')
    expect(workspace).toContain('Open object')
    expect(workspace).toContain('restoreLabel="Restore object and chat panels"')
    expect(workspace).toContain('is-chat-solo')
    // Object leads; chat / prompt / html share one right rail (tabs on the rail).
    expect(workspace).toContain("visiblePanes.push('object')")
    expect(workspace).toContain("visiblePanes.push('side')")
    expect(workspace).toContain("openSide('chat')")
    expect(workspace).toContain("openSide('prompt')")
    expect(workspace).toContain("openSide('html')")
    expect(workspace).toContain("openSide('editor')")
    expect(workspace).not.toContain('>Read<')
    expect(workspace).not.toContain('Read\n')
    expect(workspace).toContain("'Prompt'")
    expect(workspace).toContain('object-workspace-rail-tabs')
    expect(workspace).toContain('PaneHeader')
    expect(header).toContain('sand-pane-header')
    expect(header).toContain('RestoreIcon')
    expect(page).toContain("postType !== 'text' ? 'object=1' : ''")
    expect(styles).toContain('.object-workspace.panels-2')
    expect(styles).not.toContain('.object-chat-tray-face')
  })

  it('keeps prompt editing on the shared right rail and available to every object type', () => {
    const workspace = source('src/app/sand/ObjectWorkspace.tsx')
    const editor = source('src/app/sand/ZinePromptEditor.tsx')
    const page = source('src/app/sand/[handle]/[slug]/page.tsx')
    const promptRoute = source('src/app/api/artifacts/[artifactId]/prompt/route.ts')
    const generation = source('src/app/api/artifacts/[artifactId]/generate/route.ts')
    expect(workspace).toContain('hidden={!editVisible}')
    expect(workspace).toContain('hidden={!chatVisible}')
    expect(workspace).toContain('hidden={!promptVisible}')
    expect(workspace).toContain('hidden={!htmlVisible}')
    expect(workspace).toContain('hidden={!editorVisible}')
    expect(editor).toContain('disabled={busy')
    expect(editor).not.toContain('disabled={working || prompt.trim() === originalPrompt.trim()}')
    // Revert must hit the live master-prompt API — never the stale SSR snapshot.
    expect(editor).toContain("rebuildOnly: true")
    expect(editor).not.toContain('setPrompt(originalPrompt)')
    expect(page).toContain('prompt={objectPrompt ? (')
    expect(page).toContain('html={canEditObjectPrompt ? (')
    expect(page).not.toContain("prompt={artifact.type === 'zine'")
    expect(promptRoute).toContain("'artifact-design-prompt'")
    expect(promptRoute).not.toContain('Prompt editing is currently available for zines')
    expect(generation).toContain("provider: 'artifact-design-prompt'")
    expect(generation).toContain('scriptRecreatesStaticId(source)')
    expect(generation).toContain('repairDynamicIframes')
    expect(generation).toContain('IFRAME_STATIC_REMINDER')
  })

  it('gives every comment a shareable byline and keeps workspace sharing', () => {
    const preview = source('src/app/sand/ObjectPreview.tsx')
    const meta = source('src/app/sand/BubbleMeta.tsx')
    const workspace = source('src/app/sand/ObjectWorkspace.tsx')
    const page = source('src/app/sand/[handle]/[slug]/page.tsx')
    expect(preview).toContain('className="sand-object-preview-link"')
    expect(preview).not.toContain('sand-object-preview-menu')
    expect(meta).toContain('className="sand-msg-meta-row"')
    expect(page).toContain('url={commentUrl}')
    expect(page).toContain('who={who}')
    expect(page).toContain('resolveBubbleSpeaker')
    expect(workspace).toContain('url={shareUrl}')
    expect(workspace).toContain('title={shareTitle}')
    expect(workspace).toContain('shareOnObject')
    expect(page).toContain("query.edit === 'html'")
    expect(page).toContain("query.edit === '1'")
    expect(page).toContain('initialSideMode')
    expect(page).toContain('url={canonicalHref}')
    expect(page).toContain('label="Share"')
  })

  it('keeps composer controls below the input and object previews inside chat', () => {
    const composer = source('src/app/sand/ChatComposer.tsx')
    const page = source('src/app/sand/[handle]/[slug]/page.tsx')
    const styles = source('src/app/sand/sand.css')
    expect(composer).not.toContain("{ id: 'music', color:")
    expect(composer).not.toContain("{ id: 'analysis', color:")
    expect(composer).not.toContain('ANALYSIS_PERSONALITIES')
    expect(composer).not.toContain('/api/spotify/')
    expect(composer).not.toContain('sand-music-draft')
    expect(composer).toContain('return <>{boxBlock}{extrasBlock}</>')
    expect(styles).toContain('grid-template-columns: var(--sand-side-rail) minmax(0, 1fr) var(--sand-side-rail)')
    expect(styles).not.toContain('grid-template-columns: repeat(6, 70px)')
    expect(page).toContain("if (artifact.type === 'text') return [rendered]")
    expect(page).toContain('<ProfileArtifactCard')
    expect(page).not.toContain("chatOnly && artifact.type !== 'text'")
  })

  it('renders full front-page transcripts with the real object title', () => {
    const frontPage = source('src/app/sand/SandChatFeedPage.tsx')
    const chatPage = source('src/app/sand/[handle]/[slug]/page.tsx')
    const profilePage = source('src/app/sand/[handle]/page.tsx')
    const styles = source('src/app/sand/sand.css')
    expect(frontPage).toContain('<ChatMessageText content={visibleUserPrompt(message.content, message.provider)} />')
    expect(frontPage).toContain('<ChatMessageText content={message.content} />')
    expect(frontPage).toContain('extractArtifactPreviewImages')
    expect(frontPage).toContain('<ProfileArtifactCard')
    expect(frontPage).toContain('sand-feed-made-msg')
    expect(frontPage).toContain('FrontFilterNav')
    expect(frontPage).not.toContain('<p>Created {artifact.title}.</p>')
    expect(frontPage).not.toContain('responses.map(')
    expect(frontPage).not.toContain('excerptText(')
    expect(frontPage).toContain("orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]")
    expect(chatPage).toContain("orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]")
    expect(frontPage).toContain('artifact-generation-error')
    expect(chatPage).toContain('artifact-generation-error')
    expect(profilePage).toContain('artifact-generation-error')
    expect(frontPage).toContain('resolveBubbleSpeaker')
    expect(frontPage).toContain('reply={{ artifactId: artifact.id, threadHref: thingHref }}')
    expect(source('src/app/sand/BubbleMeta.tsx')).toContain('sand-msg-reply')
    expect(styles).toContain('border-color: color-mix(in srgb, var(--maker-text)')
    expect(styles).toContain('box-shadow: none;')
  })

  it('keeps generation status visible across panels and navigation', () => {
    const layout = source('src/app/layout.tsx')
    const bar = source('src/components/GenerationConstructionBar.tsx')
    const activity = source('src/lib/generationActivity.ts')
    const editor = source('src/app/sand/ZinePromptEditor.tsx')
    expect(layout).toContain('<GenerationConstructionBar />')
    expect(activity).toContain("GENERATION_ACTIVITY_KEY = 'wvrld-generation-activity'")
    expect(bar).toContain('generation-construction-status')
    expect(bar).toContain('generation-construction-actions')
    expect(bar).toContain('Dismiss')
    expect(bar).toContain('clearGenerationActivity(')
    expect(bar).toContain('/api/artifacts/attempts?artifactId=')
    expect(editor).toContain('startGenerationActivity({')
    // Generate bodies regularly exceed the browser's ~64KB keepalive limit.
    expect(editor).not.toContain('keepalive: true')
  })

  it('gates Sand creation and uploads behind invite-only creator access', () => {
    const session = source('src/app/api/artifacts/session/route.ts')
    const create = source('src/app/api/artifacts/route.ts')
    const upload = source('src/app/api/artifacts/uploads/route.ts')
    const publish = source('src/app/api/artifacts/[artifactId]/route.ts')
    const sign = source('src/app/api/cloudinary/sign/route.ts')
    const chat = source('src/app/api/artifacts/[artifactId]/chat/route.ts')
    expect(session).toContain("'invite_required'")
    expect(session).not.toContain("id: `maker_${randomUUID()")
    expect(create).toContain('requireSandCreator')
    expect(upload).toContain('requireSandCreator')
    expect(publish).toContain('requireSandCreator')
    expect(sign).toContain('requireSandCreator')
    expect(chat).toContain('requireSandCreator')
  })

  it('allows only admins to create and speak as another Sand profile', () => {
    const create = source('src/app/api/artifacts/route.ts')
    const chat = source('src/app/api/artifacts/[artifactId]/chat/route.ts')
    const update = source('src/app/api/artifacts/[artifactId]/route.ts')
    const composer = source('src/app/sand/ChatComposer.tsx')
    expect(create).toContain('actingAsProfileId')
    expect(create).toContain('isSiteAdmin(user)')
    expect(create).toContain('userId: profile.userId')
    expect(chat).toContain('actingAsProfileId')
    expect(chat).toContain('isSiteAdmin(user)')
    expect(update).toContain('canManageArtifact(user, existing.userId, existing.userProfileId)')
    expect(composer).toContain('actingAsProfileId')
  })

  it('reprompts a published object into a chat-first conversation with a Re: title', () => {
    const resand = source('src/app/api/artifacts/[artifactId]/resand/route.ts')
    const workspace = source('src/app/sand/ObjectWorkspace.tsx')
    expect(resand).toContain('requireSandCreator')
    expect(resand).toContain("provider: 'artifact-generation-user'")
    expect(resand).toContain("provider: 'artifact-generation-ai'")
    expect(resand).toContain('forkedFromId: original.id')
    expect(resand).toContain('`chat-${Date.now().toString(36)}`')
    expect(resand).toContain('Re: ${baseTitle}')
    expect(resand).toContain('reprompt ${typeLabel} ${title}')
    expect(workspace).toContain('Reprompt')
    expect(workspace).toContain('/resand')
    expect(workspace).toContain('ObjectVersionMenu')
    expect(workspace).toContain('versions')
  })

  it('keeps prompt Test temporary until Save and gates Update master to admins', () => {
    const editor = source('src/app/sand/ZinePromptEditor.tsx')
    const bar = source('src/components/GenerationConstructionBar.tsx')
    const activity = source('src/lib/generationActivity.ts')
    const page = source('src/app/sand/[handle]/[slug]/page.tsx')
    const generation = source('src/app/api/artifacts/[artifactId]/generate/route.ts')
    expect(editor).toContain('persistPrompt: false')
    expect(editor).toContain('publish: false')
    expect(editor).not.toContain('Saving prompt and testing')
    expect(editor).toContain('canPromoteMaster')
    expect(editor).toContain("setStatus('Update master requires a site admin session.')")
    expect(editor).toContain('setPrompt(kept)')
    expect(editor).toContain('promoteObjectMasters')
    expect(editor).toContain('loadCompanionHtml')
    expect(page).toContain('canPromoteMaster = canEditObjectPrompt && isSiteAdmin(viewer)')
    expect(source('src/app/api/artifacts/master-prompt/route.ts')).toContain('persistMasterPrompt')
    expect(source('src/app/sand/ArtifactHtmlEditor.tsx')).toContain('promoteObjectMasters')
    expect(activity).toContain("'testing'")
    expect(editor).toContain('DRAFT VERSION READY • PUBLISH OR DISCARD?')
    expect(bar).toContain('generation-construction-save-test')
    expect(bar).toContain('discardTest')
    expect(bar).toContain("shown.state === 'testing'")
    expect(bar).toContain('publish: true')
    expect(bar).toContain("'Publish'")
    expect(bar).toContain("pending.kind === 'card'")
    const cardEditor = source('src/app/sand/ArtifactCardEditors.tsx')
    expect(cardEditor).toContain('persist: false')
    expect(source('src/app/api/artifacts/[artifactId]/card/route.ts')).toContain('persistCard')
    expect(cardEditor).toContain("kind: 'card'")
    expect(generation).toContain('const publishRevision = body.publish === true')
    expect(generation).toContain('defaultCuratedModel')
    expect(generation).toContain("last.tier === 'flagship'")
    expect(generation).toContain('FLAGSHIP_TYPES.has(postType)')
    expect(generation).toContain("postType === 'research'")
    expect(generation).toContain('applyMasterShellToHtml')
    expect(generation).toContain('readMasterShell(postType)')
  })
})
