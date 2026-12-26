# Twitter Archive Import with Queue System

## ✅ **What Changed**

Your database now has a **`source` field** on the `URL` table to classify where URLs come from:

- **`"user"`** - Normal user posts (default) - **shown everywhere**
- **`"queue"`** - Twitter archive imports - **hidden from main site**
- **`"import"`** - Bulk imports - **hidden from main site**

### **Queue URLs are:**
- ✅ Stored in your database
- ✅ Processed by your metadata scraper (Iframely, OpenGraph, Microlink)
- ✅ Get thumbnails, titles, descriptions
- ❌ **Hidden from all main site queries** (Posts API, URLs API, Sites API, etc.)
- ✅ **Only visible in the archive browser** via `/api/archive/queue`

---

## 🚀 **How to Use**

### **Step 1: Run Database Migration**

```bash
# Apply the schema change
npx prisma migrate dev --name add_url_source

# Or if you want to manually apply:
# The migration is in: prisma/migrations/add_url_source/migration.sql
```

This adds:
- `source` column to `URL` table (default: `"user"`)
- Index on `source` for fast filtering
- Sets all existing URLs to `source="user"`

### **Step 2: Import Twitter Archive**

```bash
# Test with a small batch first
node scripts/import-twitter-archive.js --dry-run --limit=10

# Import high-quality content (retweets with good engagement)
node scripts/import-twitter-archive.js --retweets-only --min-engagement=30

# Import URLs with media
node scripts/import-twitter-archive.js --media-only --min-engagement=20

# Or import everything
node scripts/import-twitter-archive.js
```

**What happens:**
- URLs are added to database with `source="queue"`
- Marked as `metadataStatus="PENDING"`
- **Hidden from your main WVRLD site**

### **Step 3: Fetch Thumbnails**

```bash
# Process metadata for all pending URLs
npm run process-metadata -- --all
```

**What happens:**
- Your existing metadata scraper runs
- Fetches from Iframely → OpenGraph → Microlink
- Updates URLs with:
  - `title` - Page title
  - `description` - Meta description
  - `image1` - Thumbnail/preview image
  - `metadataStatus="SUCCESS"` or `"FAILED"`

### **Step 4: View in Archive Browser**

The archive browser (`/archive`) will now show:
- ✅ **Original Twitter archive data** (from JSON)
- ✅ **Enriched with scraped metadata** (thumbnails, titles)
- Uses `/api/archive/queue` to fetch URLs with `source="queue"`

---

## 📊 **Check Status**

### **Via API:**

```bash
# Check queue stats
curl http://localhost:3008/api/archive/queue | jq '.stats'

# Get queue URLs with metadata
curl http://localhost:3008/api/archive/queue?limit=10

# Filter by domain
curl "http://localhost:3008/api/archive/queue?domain=youtube.com"

# Check metadata processing status
curl http://localhost:3008/api/metadata
```

### **Via Database:**

```sql
-- Count by source
SELECT source, COUNT(*) FROM "URL" GROUP BY source;

-- Queue URLs by metadata status
SELECT metadataStatus, COUNT(*) 
FROM "URL" 
WHERE source = 'queue' 
GROUP BY metadataStatus;

-- Queue URLs with thumbnails
SELECT COUNT(*) FROM "URL" 
WHERE source = 'queue' AND image1 IS NOT NULL;
```

---

## 🎯 **Import Options**

```bash
--dry-run              # Preview without importing
--limit=N              # Import only N URLs
--min-engagement=N     # Only URLs with N+ likes+retweets
--retweets-only        # Only import retweets
--media-only           # Only import URLs with media
```

### **Recommended Import Strategy:**

```bash
# Phase 1: High-quality retweets (the best stuff)
node scripts/import-twitter-archive.js --retweets-only --min-engagement=50

# Phase 2: Process metadata
npm run process-metadata -- --all

# Phase 3: Check results in archive browser
# http://localhost:3008/archive

# Phase 4: Import more if you like it
node scripts/import-twitter-archive.js --media-only --min-engagement=20
npm run process-metadata -- --all
```

---

## 🔍 **How Main Site is Protected**

### **Updated APIs to exclude queue:**

1. **`/api/posts`** - Filters `url.where.source: { not: 'queue' }`
2. **`/api/urls`** - Filters `source: { not: 'queue' }`
3. **`/api/sites/[domain]`** - Filters `source: { not: 'queue' }`

### **New APIs for queue access:**

1. **`/api/archive/queue`** - Get queue URLs with metadata
2. **`/api/archive/import`** - Bulk import URLs as queue

---

## 📂 **Files Created/Modified**

```
prisma/schema.prisma                        - Added source field to URL
prisma/migrations/add_url_source/           - Migration SQL
scripts/import-twitter-archive.js           - Import tool
src/app/api/archive/import/route.ts         - Import endpoint
src/app/api/archive/queue/route.ts          - Queue access endpoint
src/app/api/posts/route.ts                  - Exclude queue filter
src/app/api/urls/route.ts                   - Exclude queue filter
src/app/api/sites/[domain]/route.ts         - Exclude queue filter
```

---

## ❓ **FAQ**

**Q: Will queue URLs appear on my main WVRLD site?**  
A: No! They have `source="queue"` and are filtered out of all main queries.

**Q: Can I convert queue URLs to regular URLs later?**  
A: Yes! Just update `source` from `"queue"` to `"user"` and they'll appear on your site.

**Q: What if I import a URL that's already in my database?**  
A: The import script checks for duplicates by URL and skips them.

**Q: Can I delete queue URLs?**  
A: Yes, via SQL: `DELETE FROM "URL" WHERE source = 'queue';`

**Q: Will this use my Iframely quota?**  
A: Yes, but you have 200k/month and ~5,400 URLs = only 3% of quota!

**Q: Can I import as Posts (not just URLs)?**  
A: The current script only imports URLs. We can extend it to create Posts with comments if you want.

**Q: How do I see queue URLs in the archive browser?**  
A: The browser will use `/api/archive/queue` to fetch URLs with metadata. I'll update the UI next.

---

## 🎨 **Next Step: Update Archive Browser**

The archive browser currently loads from JSON. We should update it to:

1. **Try to load from DB first** (via `/api/archive/queue`)
2. **Merge with JSON data** (for metadata not yet scraped)
3. **Show thumbnail from DB** when available (image1)
4. **Fall back to JSON media** when not

Want me to update the archive browser to use the queue API?
