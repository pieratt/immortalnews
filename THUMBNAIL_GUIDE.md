# Getting Thumbnails for Your Twitter Archive

You have **two options** for adding thumbnails to your archive URLs:

---

## ✅ **Option 1: Import to Database (RECOMMENDED)**

**Why this is better:**
- Uses your existing Iframely + OpenGraph + Microlink scraping system
- URLs become part of your main WVRLD site
- One-time processing, then cached forever
- Can interact with them (save, share, etc.)
- More reliable thumbnail quality

### **Steps:**

#### 1. **Test with a small batch first:**

```bash
# Dry run - see what would be imported
node scripts/import-twitter-archive.js --dry-run --limit=10

# Import just 10 URLs for testing
node scripts/import-twitter-archive.js --limit=10
```

#### 2. **Import high-quality URLs:**

```bash
# Import only popular content (top engagement)
node scripts/import-twitter-archive.js --min-engagement=50

# Import only retweets (content from others)
node scripts/import-twitter-archive.js --retweets-only

# Import only URLs with media
node scripts/import-twitter-archive.js --media-only

# Or import everything
node scripts/import-twitter-archive.js
```

#### 3. **Fetch metadata/thumbnails:**

```bash
# Process in batches (safe, recommended)
npm run process-metadata

# Or process ALL at once
npm run process-metadata -- --all
```

**This runs your existing metadata processor** which:
- Fetches from **Iframely** (paid, reliable, 200k free/mo)
- Falls back to **OpenGraph** scraping
- Falls back to **Microlink screenshots** as last resort
- Handles special cases: YouTube, Twitter, Spotify, Instagram, etc.

#### 4. **Check progress:**

```bash
# See stats
curl http://localhost:3008/api/metadata

# View in your main WVRLD site
# URLs will appear with thumbnails!
```

### **Import Options:**

```bash
--dry-run              Preview without importing
--limit=N              Import only N URLs
--min-engagement=N     Only URLs with N+ likes+retweets
--retweets-only        Only import retweets
--media-only           Only import URLs with media
```

### **What gets imported:**

Each URL is added to your `URL` table with:
- `url` - The link
- `domain` - Extracted domain
- `metadataStatus: 'PENDING'` - Triggers scraping
- No Posts created (just URL records)

---

## 🎨 **Option 2: On-Demand API (For Testing)**

If you want to **test without importing** to DB first:

### **New API Endpoint:**

```typescript
GET /api/archive/thumbnail?url=https://example.com
```

Returns:
```json
{
  "success": true,
  "thumbnail": "https://...",
  "source": "iframely" // or "microlink"
}
```

### **Update Archive Page to Use It:**

You could modify `/archive/page.tsx` to fetch thumbnails on-demand:

```typescript
// Add state for loaded thumbnails
const [thumbnails, setThumbnails] = useState<Map<string, string>>(new Map())

// Fetch thumbnail for a URL
async function fetchThumbnail(url: string) {
  try {
    const res = await fetch(`/api/archive/thumbnail?url=${encodeURIComponent(url)}`)
    const data = await res.json()
    if (data.success) {
      setThumbnails(prev => new Map(prev).set(url, data.thumbnail))
    }
  } catch (err) {
    console.error('Thumbnail fetch failed:', err)
  }
}

// In your render, use archive media or fetched thumbnail
const displayImage = mediaUrl || thumbnails.get(url.url)
```

**Downsides:**
- Slower (fetches on page load)
- Rate limits on Iframely/Microlink APIs
- Not cached (re-fetches every time)
- No metadata like title/description

---

## 📊 **Your Current Metadata System**

You already have a **production-grade system**:

### **Services Used:**

1. **Iframely** (Primary)
   - API Key: `62d021b2a197aa0bd3ca0e9475207822`
   - 200,000 free requests/month
   - Best quality thumbnails
   - Handles most sites

2. **OpenGraph Scraper** (Fallback)
   - Direct HTML parsing
   - Free, unlimited
   - Works when Iframely doesn't

3. **Microlink** (Last Resort)
   - Screenshots of pages
   - Free tier: 50 reqs/day
   - Good for sites without OG images

### **Special Handling:**

Your system already knows how to handle:
- YouTube (oEmbed API)
- Twitter/X (oEmbed + profile scraping)
- Spotify (oEmbed)
- Tumblr (oEmbed + custom domains)
- Instagram (screenshots)
- PDFs, images, etc.

### **Processing Rate:**

- Processes 10 URLs per batch by default
- Can process all with `--all` flag
- ~1-2 seconds per URL (with rate limits)
- Runs async in background

---

## 🎯 **My Recommendation**

**Import your best URLs to the database:**

```bash
# Step 1: Import high-engagement retweets (the good stuff)
node scripts/import-twitter-archive.js --retweets-only --min-engagement=30

# Step 2: Fetch their thumbnails
npm run process-metadata -- --all

# Step 3: Check the archive browser
# http://localhost:3008/archive
# Now with real thumbnails from Iframely!

# Step 4: Import more if you like the results
node scripts/import-twitter-archive.js --media-only
npm run process-metadata -- --all
```

This way:
- ✅ URLs are in your DB (can save/share them)
- ✅ Thumbnails are scraped once, cached forever
- ✅ Uses your production-grade metadata system
- ✅ Best quality images from Iframely
- ✅ Archive browser shows real thumbnails
- ✅ Can filter "Popular Only" in the UI

---

## 📝 **Files Created**

```
scripts/import-twitter-archive.js    - Bulk import tool
src/app/api/archive/import/route.ts  - Import API endpoint
src/app/api/archive/thumbnail/route.ts - On-demand thumbnail API
```

---

## ❓ **FAQ**

**Q: Will this use up my Iframely quota?**  
A: With 5,394 URLs and 200k free/month, you're only using ~3% of your quota. Plenty of room!

**Q: What if some URLs fail?**  
A: The metadata processor marks them as `FAILED` and moves on. You can re-run later or check logs.

**Q: Can I import as Posts with comments?**  
A: Yes! The import script has all the data (comments, authors, dates). We can extend it to create full Posts if you want.

**Q: Will duplicates be created?**  
A: No - the script checks `url` uniqueness and skips existing URLs.

**Q: How long does metadata processing take?**  
A: ~5,400 URLs at 1.5s each = ~2.5 hours for everything. But you can import selectively!

---

Ready to start? I recommend:

```bash
node scripts/import-twitter-archive.js --dry-run --limit=10
```

This shows you exactly what would be imported without touching the DB. Then you can proceed!
