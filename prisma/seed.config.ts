// seed.config.ts
// Canonical "truth" for initial users, user profiles, and posts.

/**
 * APP USERS (Prisma `User`)
 * Users are just emails for login - no names or images
 */
export const VISITOR_USER_EMAIL = 'visitor@wvrld.app'

export const SEED_USERS = [
  {
    handle: 'srfcity',
    email: 'person1@example.com',
    role: 'owner',
  },
  {
    handle: 'pieratt',
    email: 'person2@example.com',
    role: 'owner',
  },
  {
    handle: 'catherine',
    email: 'person3@example.com',
    role: 'editor',
  },
  {
    handle: 'turek',
    email: 'person4@example.com',
    role: 'member',
  },
  {
    handle: 'visitor',
    email: VISITOR_USER_EMAIL,
    role: 'member',
  },
]

/**
 * USER PROFILES (Prisma `UserProfile`)
 * Public personas for users - 1:1 with User via userId
 */
export const SEED_USER_PROFILES = [
  {
    handle: 'srfcity',
    displayName: 'SVRF',
    bio: 'Curated internet discovery',
    color: '#8A7AFF',
  },
  {
    handle: 'pieratt',
    displayName: 'Ben Pieratt',
    bio: 'Designer, founder, collector of light',
    color: '#FF8A3C',
  },
  {
    handle: 'catherine',
    displayName: 'Catherine Leigh Schmidt',
    bio: 'Artist, writer, internet scenes & postcapitalist infra',
    color: '#FF5FA8',
  },
  {
    handle: 'visitor',
    displayName: 'Visitor',
    bio: 'Anonymous visitor',
    color: '#666666',
  },
]

/**
 * POSTS (Prisma `Post`)
 * 
 * Posts can contain:
 * - comment only (text post)
 * - url only (link post)
 * - comment + url (link with commentary)
 * 
 * Posts with replyTo are replies to the specified thread key.
 * Thread keys are stable identifiers for root posts defined here.
 */
export const SEED_POSTS: Array<{
  key?: string        // Optional stable key for referencing as parent
  author: string      // User handle
  comment?: string    // Text content
  url?: string        // URL (will be normalized and linked to URL metadata table)
  replyTo?: string    // Thread key this post is a reply to
}> = [
  // ============================================
  // ROOT POSTS (former playlists become text-only root posts)
  // ============================================
  
  { key: 'meta', author: 'srfcity', comment: 'SVRF itself: docs, surfaces, and project context' },
  { key: 'jung', author: 'pieratt', comment: 'Ancient wisdom, theology, myth and strange cognition' },
  { key: 'text-only-news', author: 'pieratt', comment: 'Minimal, distraction-free news sources' },
  { key: 'uniform', author: 'pieratt', comment: 'Patterns, work, ritual and the best of everyday life' },
  { key: 'friends', author: 'catherine', comment: 'Personal sites and projects from friends' },
  { key: 'fine-bots', author: 'catherine', comment: 'Curated art and history bots on X' },
  { key: 'what-are-you-building', author: 'pieratt', comment: 'What are you building this week?' },
  { key: 'beautiful-internet-principles', author: 'pieratt', comment: 'What makes a corner of the internet feel beautiful?' },
  { key: 'show-your-workbench', author: 'catherine', comment: 'Show us your workbench: tools, tabs, sketches, half-built things' },
  { key: 'membership-and-trust', author: 'pieratt', comment: 'How should membership and trust work on a smaller internet?' },

  // ============================================
  // META - replies from srfcity
  // ============================================
  { author: 'srfcity', url: 'https://verygoods.co/smallness', comment: 'One of my favorite essays on doing less', replyTo: 'meta' },
  { author: 'srfcity', url: 'https://x.com/pieratt', replyTo: 'meta' },
  { author: 'srfcity', url: 'https://x.com/srfcity', replyTo: 'meta' },

  // ============================================
  // BUILDER FORUM STARTERS
  // ============================================
  { author: 'pieratt', comment: 'I am trying to separate the shared library from the discussion layer. The library should feel like infrastructure; the forum should feel like people in a room.', replyTo: 'what-are-you-building' },
  { author: 'catherine', comment: 'Comfortable defaults matter. A forum should tell you where to read, where to reply, and what changed since last time without making you learn a product language first.', replyTo: 'beautiful-internet-principles' },
  { author: 'pieratt', comment: 'Today my workbench is Prisma schema tabs, browser extension logs, and a dangerous number of localhost windows.', replyTo: 'show-your-workbench' },
  { author: 'catherine', comment: 'Trust might start with invitations, but it has to become legible behavior: what people collect, what they build, how they respond, what they care for over time.', replyTo: 'membership-and-trust' },

  // ============================================
  // ESOTERICA - replies from pieratt and catherine
  // ============================================
  { author: 'pieratt', url: 'https://www.amazon.com/New-Testament-David-Bentley-Hart/dp/0300265700', comment: 'The best modern translation of the New Testament', replyTo: 'jung' },
  { author: 'pieratt', url: 'https://www.youtube.com/watch?v=biituMdWEBs', comment: 'Jonathan Pageau on symbolism', replyTo: 'jung' },
  { author: 'pieratt', url: 'https://www.youtube.com/watch?v=KgXaIYpAEHQ', replyTo: 'jung' },
  { author: 'pieratt', url: 'https://mysticsymbolism.com/', replyTo: 'jung' },
  { author: 'pieratt', url: 'https://www.amazon.com/Inner-Game-Tennis-Classic-Performance-ebook/dp/B003T0G9E4', replyTo: 'jung' },
  { author: 'pieratt', url: 'https://www.youtube.com/watch?v=ZovuMVY2WMA&t=3s', replyTo: 'jung' },
  { author: 'pieratt', url: 'https://www.amazon.com/Beginners-Guide-Constructing-Universe-Mathematical/dp/1591431352', replyTo: 'jung' },
  { author: 'pieratt', url: 'https://www.amazon.com/Plant-Intelligence-Imaginal-Realm-Perception/dp/1591431352', replyTo: 'jung' },
  // Catherine's contributions to Esoterica
  { author: 'catherine', url: 'https://x.com/MichaelShindler/status/1954671517595521362', replyTo: 'jung' },
  { author: 'catherine', url: 'https://x.com/amicusadastra/status/1955265180759130163', replyTo: 'jung' },
  { author: 'catherine', url: 'https://cath.land/Eobchae_Schmidt_Shinbaum_2022.pdf', replyTo: 'jung' },
  { author: 'catherine', url: 'https://cath.land/zines/disconnection-zine-2019.pdf', replyTo: 'jung' },
  { author: 'catherine', url: 'https://x.com/joodalooped/status/1949749896543646039', replyTo: 'jung' },

  // ============================================
  // TEXT-ONLY NEWS - replies from pieratt
  // ============================================
  { author: 'pieratt', url: 'http://68k.news/', replyTo: 'text-only-news' },
  { author: 'pieratt', url: 'https://text.npr.org/', replyTo: 'text-only-news' },
  { author: 'pieratt', url: 'https://www.cbc.ca/lite/news?sort=editors-picks', replyTo: 'text-only-news' },
  { author: 'pieratt', url: 'https://en.wikipedia.org/wiki/Portal:Current_events', replyTo: 'text-only-news' },
  { author: 'pieratt', url: 'https://lite.cnn.com/', replyTo: 'text-only-news' },
  { author: 'pieratt', url: 'https://news.ycombinator.com/', replyTo: 'text-only-news' },

  // ============================================
  // UNIFORM - replies from pieratt and catherine
  // ============================================
  { author: 'pieratt', url: 'https://www.amazon.com/Zojirushi-NS-WAC10-WD-5-5-Cup-Uncooked-Cooker/dp/B00ISPBXDM', replyTo: 'uniform' },
  { author: 'pieratt', url: 'https://www.uniqlo.com/us/en/products/E465193-000/00', replyTo: 'uniform' },
  { author: 'pieratt', url: 'https://www.uniqlo.com/us/en/products/E479525-000/00', replyTo: 'uniform' },
  { author: 'pieratt', url: 'https://www.allrecipes.com/recipe/214637/kristens-parmesan-roasted-potatoes/', replyTo: 'uniform' },
  // Catherine's contribution to Uniform
  { author: 'catherine', url: 'https://www.ebay.com/b/French-Easel/41204/bn_7023245619', replyTo: 'uniform' },

  // ============================================
  // FRIENDS - replies from catherine
  // ============================================
  { author: 'catherine', url: 'https://jtriley.com/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://pieratt.com/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://www.communet.xyz/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://frugal.systems/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://zsowe.github.io/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://sangaline.com/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://adinaglickstein.com/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://www.orionreed.com/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://drewrmosman.com/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://tactileinput.substack.com/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://simonwhybray.com/', replyTo: 'friends' },
  { author: 'catherine', url: 'https://www.pattykimhamilton.com/', replyTo: 'friends' },

  // ============================================
  // FINE BOTS - replies from catherine
  // ============================================
  { author: 'catherine', url: 'https://x.com/artistkuindzhi', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/Fanrizio21', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/impression_ists', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/wikivictorian', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/WilhelmGustloff', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/NouveauDeco', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/NewDealMurals', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/dreamerbook', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/DailyClassicArt', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/Andrew_N_Wyeth', replyTo: 'fine-bots' },
  { author: 'catherine', url: 'https://x.com/cezanneart', replyTo: 'fine-bots' },
]
