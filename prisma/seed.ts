import { PrismaClient } from '@prisma/client'
import { SEED_USERS, SEED_USER_PROFILES, SEED_POSTS } from './seed.config'

const prisma = new PrismaClient()

// URL normalization helper
function normalizeUrl(input: string): string {
  try {
    const u = new URL(input)
    u.hash = ''
    // Strip common tracking parameters
    const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref']
    trackingParams.forEach(p => u.searchParams.delete(p))
    // Normalize trailing slashes
    if (u.pathname !== '/' && u.pathname.endsWith('/')) {
      u.pathname = u.pathname.slice(0, -1)
    }
    return u.toString()
  } catch {
    return input.trim()
  }
}

async function main() {
  // SAFETY CHECK: Prevent accidental data loss in production
  if (process.env.NODE_ENV === 'production') {
    throw new Error('❌ SEED SCRIPT BLOCKED: Cannot run seed in production!')
  }

  // Count existing user profiles to warn user
  const existingUserProfiles = await prisma.userProfile.count()
  if (existingUserProfiles > 10) {
    console.log(`⚠️  WARNING: Found ${existingUserProfiles} user profiles in database (more than seed data)`)
    console.log('⚠️  This seed will DELETE ALL profiles, posts, and URLs!')
    console.log('⚠️  Press Ctrl+C within 5 seconds to cancel...')
    await new Promise(resolve => setTimeout(resolve, 5000))
  }

  console.log('🌱 Resetting database…')

  // Delete in proper order to respect foreign keys
  await prisma.post.deleteMany()
  await prisma.collect.deleteMany()
  await prisma.uRLTag.deleteMany()
  await prisma.prompt.deleteMany()
  await prisma.relationship.deleteMany()
  await prisma.click.deleteMany()
  await prisma.uRL.deleteMany()
  await prisma.userProfile.deleteMany()

  await seedCanonicalTags()

  console.log('👤 Creating users…')
  const userMap = new Map<string, { id: string; email: string | null }>()

  for (const seedUser of SEED_USERS) {
    let user = await prisma.user.findUnique({ where: { email: seedUser.email } })
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: seedUser.email,
          emailVerified: new Date(),
          role: (seedUser as any).role || 'member'
        }
      })
      console.log(`  ✓ Created user: ${seedUser.handle} (${seedUser.email}) [${(seedUser as any).role || 'member'}]`)
    } else {
      console.log(`  ✓ Found existing user: ${seedUser.handle} (${seedUser.email})`)
    }
    userMap.set(seedUser.handle.toLowerCase(), user)
  }

  console.log('👥 Creating user profiles…')
  const userProfileMap = new Map<string, { id: number; username: string; slug: string; userId: string }>()

  for (const seedProfile of SEED_USER_PROFILES) {
    const user = userMap.get(seedProfile.handle.toLowerCase())
    
    if (!user) {
      console.log(`  ⚠️  Warning: No user found for profile ${seedProfile.handle}`)
      continue
    }

    const slug = seedProfile.handle.toLowerCase()
    
    const userProfile = await prisma.userProfile.create({
      data: {
        userId: user.id,
        username: seedProfile.handle.toLowerCase(),
        slug,
        title: seedProfile.displayName,
        description: seedProfile.bio ?? null,
        color1: seedProfile.color ?? '#e6e6e6',
        color2: '#111111',
      }
    })

    userProfileMap.set(seedProfile.handle.toLowerCase(), { ...userProfile, userId: user.id })

    console.log(`  ✓ Created USER PROFILE: ${seedProfile.displayName} (@${seedProfile.handle})`)
  }

  console.log('📝 Creating posts…')
  
  // Map to store post IDs by their key (for replies)
  const postKeyMap = new Map<string, number>()
  
  // Calculate timestamps - spread over 30 days
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  
  // First pass: create root posts (those with keys, no replyTo)
  const rootPosts = SEED_POSTS.filter(p => p.key && !p.replyTo)
  
  for (let i = 0; i < rootPosts.length; i++) {
    const postData = rootPosts[i]
    const profile = userProfileMap.get(postData.author.toLowerCase())
    
    if (!profile) {
      console.log(`  ⚠️  Profile not found for author: ${postData.author}`)
      continue
    }

    // Calculate timestamp
    const timeProgress = i / rootPosts.length
    const timestampMs = thirtyDaysAgo.getTime() + (timeProgress * 10 * 24 * 60 * 60 * 1000) // First 10 days for root posts
    const createdAt = new Date(timestampMs)

    // Handle URL if present
    let urlId: number | null = null
    if (postData.url) {
      const normalizedUrl = normalizeUrl(postData.url)
      const parsedUrl = new URL(normalizedUrl)
      
      let url = await prisma.uRL.findUnique({ where: { url: normalizedUrl } })
      if (!url) {
        url = await prisma.uRL.create({
          data: {
            url: normalizedUrl,
            domain: parsedUrl.hostname,
            userId: profile.userId,
            metadataStatus: 'PENDING',
            createdAt,
            updatedAt: createdAt,
          }
        })
      }
      urlId = url.id
    }

    const post = await prisma.post.create({
      data: {
        userId: profile.userId,
        userProfileId: profile.id,
        comment: postData.comment || null,
        urlId,
        parentPostId: null,
        rootPostId: null,
        visibility: 'public',
        createdAt,
        updatedAt: createdAt,
      }
    })

    if (postData.key) {
      postKeyMap.set(postData.key, post.id)
    }

    console.log(`  ✓ Root post by ${postData.author}: "${postData.comment?.slice(0, 40)}..."`)
  }

  // Second pass: create reply posts
  const replyPosts = SEED_POSTS.filter(p => p.replyTo)
  
  // Shuffle replies for natural interleaving
  const shuffledReplies = [...replyPosts].sort(() => Math.random() - 0.5)
  
  for (let i = 0; i < shuffledReplies.length; i++) {
    const postData = shuffledReplies[i]
    const profile = userProfileMap.get(postData.author.toLowerCase())
    
    if (!profile) {
      console.log(`  ⚠️  Profile not found for author: ${postData.author}`)
      continue
    }

    const parentPostId = postKeyMap.get(postData.replyTo!)
    if (!parentPostId) {
      console.log(`  ⚠️  Parent post not found: ${postData.replyTo}`)
      continue
    }

    // Calculate timestamp (remaining 20 days for replies, interleaved)
    const timeProgress = i / shuffledReplies.length
    const baseTime = thirtyDaysAgo.getTime() + (10 * 24 * 60 * 60 * 1000) // Start after root posts
    const timestampMs = baseTime + (timeProgress * 20 * 24 * 60 * 60 * 1000)
    const createdAt = new Date(timestampMs)

    // Handle URL if present
    let urlId: number | null = null
    if (postData.url) {
      const normalizedUrl = normalizeUrl(postData.url)
      let parsedUrl: URL
      try {
        parsedUrl = new URL(normalizedUrl)
      } catch {
        parsedUrl = new URL(`https://${normalizedUrl}`)
      }
      
      let url = await prisma.uRL.findUnique({ where: { url: normalizedUrl } })
      if (!url) {
        url = await prisma.uRL.create({
          data: {
            url: normalizedUrl,
            domain: parsedUrl.hostname,
            userId: profile.userId,
            metadataStatus: 'PENDING',
            createdAt,
            updatedAt: createdAt,
          }
        })
      }
      urlId = url.id
    }

    // For replies, rootPostId = parentPostId since we only have 1 level deep in seed
    // In real usage, rootPostId would be the original root of the thread
    await prisma.post.create({
      data: {
        userId: profile.userId,
        userProfileId: profile.id,
        comment: postData.comment || null,
        urlId,
        parentPostId,
        rootPostId: parentPostId, // Root is the parent for 1-level deep replies
        visibility: 'public',
        createdAt,
        updatedAt: createdAt,
      }
    })

    const displayContent = postData.url 
      ? postData.url.slice(0, 50) + '...'
      : postData.comment?.slice(0, 50) || 'empty'
    console.log(`  ✓ Reply to [${postData.replyTo}] by ${postData.author}: ${displayContent}`)
  }

  // Print summary
  const userCount = await prisma.user.count()
  const userProfileCount = await prisma.userProfile.count()
  const postCount = await prisma.post.count()
  const urlCount = await prisma.uRL.count()
  const rootPostCount = await prisma.post.count({ where: { parentPostId: null } })
  const replyCount = await prisma.post.count({ where: { NOT: { parentPostId: null } } })

  console.log('\n✅ Seed complete!')
  console.log(`📊 Summary:`)
  console.log(`   • ${userCount} users`)
  console.log(`   • ${userProfileCount} user profiles`)
  console.log(`   • ${postCount} total posts`)
  console.log(`     - ${rootPostCount} root posts`)
  console.log(`     - ${replyCount} replies`)
  console.log(`   • ${urlCount} URLs`)
}

async function seedCanonicalTags() {
  console.log('🏷️  Seeding canonical tags…')

  const tags = [
    // QUALITY tags
    { slug: 'god', label: 'God', category: 'QUALITY', sortOrder: 1 },
    { slug: 'mind', label: 'Mind', category: 'QUALITY', sortOrder: 2 },
    { slug: 'beauty', label: 'Beauty', category: 'QUALITY', sortOrder: 3 },
    { slug: 'craft', label: 'Craft', category: 'QUALITY', sortOrder: 4 },
    { slug: 'body', label: 'Health', category: 'QUALITY', sortOrder: 5 },
    { slug: 'play', label: 'Play', category: 'QUALITY', sortOrder: 6 },
    { slug: 'want', label: 'Ritual', category: 'QUALITY', sortOrder: 7 },
    
    // MEDIUM tags (legacy - keeping for backwards compatibility)
    { slug: 'video', label: 'Watch', category: 'MEDIUM', sortOrder: 1 },
    { slug: 'text', label: 'Read', category: 'MEDIUM', sortOrder: 2 },
    { slug: 'audio', label: 'Listen', category: 'MEDIUM', sortOrder: 3 },
    { slug: 'image', label: 'Look', category: 'MEDIUM', sortOrder: 4 },
    { slug: 'play', label: 'Play', category: 'MEDIUM', sortOrder: 5 },
    { slug: 'make', label: 'Make', category: 'MEDIUM', sortOrder: 6 },
    
    // SIZE tags
    { slug: 'small', label: 'Small', category: 'SIZE', sortOrder: 1 },
    { slug: 'medium', label: 'Medium', category: 'SIZE', sortOrder: 2 },
    { slug: 'large', label: 'Large', category: 'SIZE', sortOrder: 3 },
    
    // INTENT tags - unified content classification
    { slug: 'listen', label: 'Listen', category: 'INTENT', sortOrder: 1 },
    { slug: 'watch', label: 'Watch', category: 'INTENT', sortOrder: 2 },
    { slug: 'look', label: 'Look', category: 'INTENT', sortOrder: 3 },
    { slug: 'read', label: 'Read', category: 'INTENT', sortOrder: 4 },
    { slug: 'follow', label: 'Follow', category: 'INTENT', sortOrder: 5 },
    { slug: 'buy', label: 'Buy', category: 'INTENT', sortOrder: 6 },

  ]

  for (const tag of tags) {
    await prisma.tag.upsert({
      where: { slug: tag.slug },
      update: tag,
      create: tag,
    })
  }

  console.log(`  ✓ Created ${tags.length} canonical tags`)

  // Create aliases for INTENT tags (allows #music → listen, #shop → buy, etc.)
  const intentAliases = [
    // Listen aliases
    { alias: '#listen', tagSlug: 'listen' },
    { alias: '#audio', tagSlug: 'listen' },
    { alias: '#podcast', tagSlug: 'listen' },
    { alias: '#music', tagSlug: 'listen' },
    { alias: '#song', tagSlug: 'listen' },
    { alias: '#album', tagSlug: 'listen' },
    
    // Watch aliases
    { alias: '#watch', tagSlug: 'watch' },
    { alias: '#video', tagSlug: 'watch' },
    { alias: '#film', tagSlug: 'watch' },
    { alias: '#movie', tagSlug: 'watch' },
    { alias: '#tv', tagSlug: 'watch' },
    
    // Look aliases
    { alias: '#look', tagSlug: 'look' },
    { alias: '#image', tagSlug: 'look' },
    { alias: '#photo', tagSlug: 'look' },
    { alias: '#art', tagSlug: 'look' },
    { alias: '#design', tagSlug: 'look' },
    
    // Read aliases
    { alias: '#read', tagSlug: 'read' },
    { alias: '#article', tagSlug: 'read' },
    { alias: '#text', tagSlug: 'read' },
    { alias: '#blog', tagSlug: 'read' },
    { alias: '#news', tagSlug: 'read' },
    
    // Follow aliases
    { alias: '#follow', tagSlug: 'follow' },
    { alias: '#profile', tagSlug: 'follow' },
    { alias: '#person', tagSlug: 'follow' },
    { alias: '#people', tagSlug: 'follow' },
    { alias: '#creator', tagSlug: 'follow' },
    
    // Buy aliases
    { alias: '#buy', tagSlug: 'buy' },
    { alias: '#shop', tagSlug: 'buy' },
    { alias: '#purchase', tagSlug: 'buy' },
    { alias: '#product', tagSlug: 'buy' },
    { alias: '#store', tagSlug: 'buy' },
  ]

  console.log('🔗 Seeding intent tag aliases…')
  
  for (const { alias, tagSlug } of intentAliases) {
    const tag = await prisma.tag.findUnique({ where: { slug: tagSlug } })
    if (tag) {
      await prisma.tagAlias.upsert({
        where: { alias },
        update: { tagId: tag.id },
        create: { alias, tagId: tag.id },
      })
    }
  }

  console.log(`  ✓ Created ${intentAliases.length} intent tag aliases`)

  const placeAliases: { alias: string; tagSlug: string }[] = []

  console.log('🏠 Seeding place tag aliases…')

  for (const { alias, tagSlug } of placeAliases) {
    const tag = await prisma.tag.findUnique({ where: { slug: tagSlug } })
    if (tag) {
      await prisma.tagAlias.upsert({
        where: { alias },
        update: { tagId: tag.id },
        create: { alias, tagId: tag.id },
      })
    }
  }

  console.log(`  ✓ Created ${placeAliases.length} place tag aliases`)
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
