/**
 * Hand-picked dial from VVORLDWIDE (vvorldwide.com).
 * Frequencies match their site: djb2 of the station id, VV 1000–1999,
 * bumped when two stations hash to the same number, in dial order.
 * Snapshot of the builtin list, 87 stations.
 */

export type VvStation = {
  id: string
  name: string
  by?: string
  place?: string
  blurb: string
  tags: string[]
  home?: string
  freq: number
}

const STATIONS: VvStation[] = [
  { id: "9128", name: "9128.live", place: "Bristol, UK", blurb: "ambient & experimental music, around the clock", tags: ["ambient", "electronic"], home: "https://9128.live/", freq: 1081 },
  { id: "kexp", name: "KEXP 90.3", place: "Seattle, USA", blurb: "DJ-picked, listener-powered, wildly eclectic", tags: ["eclectic", "community"], home: "https://www.kexp.org/", freq: 1925 },
  { id: "nts1", name: "NTS 1", by: "NTS", place: "London, UK", blurb: "channel one of the London-born global station", tags: ["eclectic", "community"], home: "https://www.nts.live/", freq: 1843 },
  { id: "nts2", name: "NTS 2", by: "NTS", place: "London, UK", blurb: "the second channel", tags: ["eclectic", "community"], home: "https://www.nts.live/2", freq: 1844 },
  { id: "edm-computer", name: "Eddie's Dance Machine", blurb: "one man, one catalogue, broadcast on a schedule — everyone hears the same bar at the same time", tags: ["electronic", "dance"], home: "https://edm.computer", freq: 1279 },
  { id: "hot97", name: "Hot 97", place: "New York, USA", blurb: "where hip hop lives — WQHT, and it has been the one since 1993", tags: ["hip hop"], home: "https://hot97.com/", freq: 1280 },
  { id: "newtown", name: "Newtown Radio", place: "Brooklyn, USA", blurb: "independent radio out of Bushwick, live DJs most of the day", tags: ["eclectic", "community", "electronic"], home: "https://newtownradio.com/", freq: 1743 },
  { id: "kwsx", name: "KWSX", blurb: "WEBSEX RADIO — 24/7 from a crowd of artists and DJs scattered across the internet", tags: ["electronic", "eclectic", "community"], home: "https://radio.kwsx.online", freq: 1370 },
  { id: "rinse-fm", name: "Rinse FM", place: "London, UK", blurb: "the pirate that went legit — grime, garage, jungle and whatever is next", tags: ["electronic", "eclectic", "community"], home: "https://rinse.fm/", freq: 1302 },
  { id: "kool-fm", name: "Kool FM", by: "Rinse FM", place: "London, UK", blurb: "jungle and drum & bass, pirate since 1991 and still kool wid da k", tags: ["drum and bass", "jungle", "electronic"], home: "https://rinse.fm/kool/", freq: 1762 },
  { id: "swu-fm", name: "SWU.FM", by: "Rinse FM", place: "Bristol, UK", blurb: "the Bristol end of it — dubstep, techno, garage and bass", tags: ["electronic", "techno", "community"], home: "https://rinse.fm/swu/", freq: 1868 },
  { id: "rinse-fm-france", name: "Rinse FM France", place: "Paris, France", blurb: "the Paris channel of the same station", tags: ["electronic", "eclectic"], home: "https://rinse.fm/france/", freq: 1050 },
  { id: "skyrock", name: "Skyrock", place: "Paris, France", blurb: "premier sur le rap — the station French hip hop comes through", tags: ["hip hop"], home: "https://www.skyrock.fm/", freq: 1955 },
  { id: "skyrock-klassiks", name: "Skyrock Klassiks", by: "Skyrock", place: "Paris, France", blurb: "the back catalogue of the same", tags: ["hip hop"], home: "https://www.skyrock.fm/", freq: 1605 },
  { id: "face", name: "The Face Radio", place: "Brooklyn, USA", blurb: "soul, funk and hip hop from the soul of Brooklyn, hosted from all over", tags: ["soul", "hip hop", "community"], home: "https://thefaceradio.com/", freq: 1180 },
  { id: "capital", name: "Capital FM", place: "London, UK", blurb: "the UK's hit music station", tags: ["pop"], home: "https://www.capitalfm.com/", freq: 1659 },
  { id: "dublab", name: "dublab", place: "Los Angeles, USA", blurb: "future roots radio since 1999", tags: ["eclectic", "community"], home: "https://www.dublab.com/", freq: 1055 },
  { id: "lot", name: "The Lot Radio", place: "Brooklyn, USA", blurb: "live from a shipping container in an old vacant lot in Greenpoint", tags: ["eclectic", "community", "electronic"], home: "https://www.thelotradio.com/", freq: 1388 },
  { id: "wwoz", name: "WWOZ 90.7", place: "New Orleans, USA", blurb: "the New Orleans jazz & heritage station", tags: ["jazz", "community"], home: "https://www.wwoz.org/", freq: 1484 },
  { id: "refuge", name: "Refuge Worldwide", place: "Berlin, Germany", blurb: "community radio from Neukölln", tags: ["eclectic", "community", "electronic"], home: "https://refugeworldwide.com/", freq: 1275 },
  { id: "worldwidefm", name: "Worldwide FM", place: "London, UK", blurb: "Gilles Peterson's global music station", tags: ["eclectic", "jazz"], home: "https://www.worldwidefm.net/", freq: 1953 },
  { id: "cashmere", name: "Cashmere Radio", place: "Berlin, Germany", blurb: "experimental community radio from Lichtenberg", tags: ["eclectic", "community"], home: "https://cashmereradio.com/", freq: 1293 },
  { id: "kcrw", name: "KCRW 89.9", by: "KCRW", place: "Santa Monica, USA", blurb: "the live on-air signal: music, news & talk", tags: ["eclectic", "public"], home: "https://www.kcrw.com/", freq: 1556 },
  { id: "kcrw-e24", name: "KCRW Eclectic 24", by: "KCRW", place: "Santa Monica, USA", blurb: "24-hour music-only stream from KCRW", tags: ["eclectic", "public"], home: "https://www.kcrw.com/music/eclectic24", freq: 1660 },
  { id: "kchung", name: "KCHUNG", place: "Los Angeles, USA", blurb: "community radio from Chinatown, LA", tags: ["eclectic", "community"], home: "https://www.kchungradio.org/", freq: 1789 },
  { id: "kxlu", name: "KXLU 88.9", place: "Los Angeles, USA", blurb: "college radio from Loyola Marymount", tags: ["eclectic", "community"], home: "https://kxlu.com/", freq: 1225 },
  { id: "kspc", name: "KSPC 88.7", place: "Claremont, USA", blurb: "college radio from Pomona College", tags: ["eclectic", "community"], home: "https://kspc.org/", freq: 1894 },
  { id: "badradio", name: "Bad Radio", place: "New Zealand", blurb: "independent internet radio from Aotearoa", tags: ["eclectic"], home: "https://www.badradio.nz/", freq: 1971 },
  { id: "wrr", name: "WRR 101.1", place: "Dallas, USA", blurb: "classical, listener-supported and ad-free since it moved to KERA", tags: ["classical", "public"], home: "https://www.wrr101.org/", freq: 1464 },
  { id: "los40", name: "LOS40", place: "Madrid, Spain", blurb: "Spain's pop chart station", tags: ["pop"], home: "https://los40.com/", freq: 1703 },
  { id: "los40-classic", name: "LOS40 Classic", by: "LOS40", place: "Madrid, Spain", blurb: "the pop hits of past decades", tags: ["pop"], home: "https://los40.com/", freq: 1590 },
  { id: "los40-dance", name: "LOS40 Dance", by: "LOS40", place: "Madrid, Spain", blurb: "dance and club", tags: ["pop", "electronic", "dance"], home: "https://los40.com/", freq: 1439 },
  { id: "los40-urban", name: "LOS40 Urban", by: "LOS40", place: "Madrid, Spain", blurb: "reggaeton, hip hop and r&b", tags: ["pop", "hip hop"], home: "https://los40.com/", freq: 1900 },
  { id: "mutant", name: "Mutant Radio", place: "Tbilisi, Georgia", blurb: "mixes, interviews and live sessions from Tbilisi", tags: ["eclectic", "community", "electronic"], home: "https://www.mutantradio.net/", freq: 1630 },
  { id: "nightride", name: "Nightride FM", by: "Nightride", blurb: "synthwave, the flagship channel", tags: ["electronic", "synthwave"], home: "https://nightride.fm/", freq: 1123 },
  { id: "chillsynth", name: "Chillsynth", by: "Nightride", blurb: "the slower, dreamier end of synthwave", tags: ["electronic", "synthwave", "chill"], home: "https://nightride.fm/?station=chillsynth", freq: 1343 },
  { id: "datawave", name: "Datawave", by: "Nightride", blurb: "cyberpunk and dark electronic", tags: ["electronic", "synthwave"], home: "https://nightride.fm/?station=datawave", freq: 1402 },
  { id: "spacesynth", name: "Spacesynth", by: "Nightride", blurb: "the italo-descended cosmic strain of synth", tags: ["electronic", "synthwave"], home: "https://nightride.fm/?station=spacesynth", freq: 1767 },
  { id: "darksynth", name: "Darksynth", by: "Nightride", blurb: "darksynth and dance floor menace", tags: ["electronic", "synthwave"], home: "https://nightride.fm/?station=darksynth", freq: 1949 },
  { id: "horrorsynth", name: "Horrorsynth", by: "Nightride", blurb: "synth for the haunted house", tags: ["electronic", "synthwave", "ambient"], home: "https://nightride.fm/?station=horrorsynth", freq: 1759 },
  { id: "ebsm", name: "EBSM", by: "Nightride", blurb: "electronic body music, hard and mechanical", tags: ["electronic", "techno"], home: "https://nightride.fm/?station=ebsm", freq: 1869 },
  { id: "synthwaveeu", name: "SynthwaveRadio.eu", place: "Europe", blurb: "synthwave and retrowave, around the clock", tags: ["electronic", "synthwave"], home: "https://synthwaveradio.eu/", freq: 1536 },
  { id: "maxxi-underground", name: "Underground", by: "Maxximixx", blurb: "techno, minimal and deep house, detroit leaning", tags: ["electronic", "techno", "house"], home: "https://maxximixx.com/", freq: 1702 },
  { id: "wssr", name: "Sector Seven Radio", by: "WSSR", blurb: "across the electronic spectrum, from dub and jazz to r&b", tags: ["electronic", "house", "techno"], home: "https://wssr.stream/", freq: 1252 },
  { id: "fsr", name: "Future Sounds Radio", blurb: "drum & bass and jungle, around the clock", tags: ["electronic", "drum and bass", "jungle"], home: "https://futuresoundsradio.com/", freq: 1984 },
  { id: "am-ambient", name: "AM Ambient", by: "Stereoscenic", blurb: "ambient, all the time", tags: ["ambient"], home: "https://stereoscenic.com/", freq: 1728 },
  { id: "sleeping-pill", name: "Ambient Sleeping Pill", by: "Stereoscenic", blurb: "ambient radio for sleep & relaxation", tags: ["ambient"], home: "https://ambientsleepingpill.com/", freq: 1698 },
  { id: "kyoto", name: "The Kyoto Connection", blurb: "japanese ambient, environmental and new age, curated around the clock", tags: ["japanese", "ambient"], home: "https://www.thekyotoconnection.com/radio/", freq: 1972 },
  { id: "japanhits", name: "Japan Hits", by: "asia DREAM radio", blurb: "j-pop hits, all day", tags: ["japanese", "pop"], home: "https://asiadreamradio.com/", freq: 1215 },
  { id: "soma-dronezone", name: "Drone Zone", by: "SomaFM", place: "San Francisco, USA", blurb: "served best chilled, safe with most medications. atmospheric textures with minimal beats", tags: ["ambient"], home: "https://somafm.com/dronezone/", freq: 1790 },
  { id: "soma-deepspaceone", name: "Deep Space One", by: "SomaFM", place: "San Francisco, USA", blurb: "deep ambient electronic, experimental & space music", tags: ["ambient", "electronic"], home: "https://somafm.com/deepspaceone/", freq: 1310 },
  { id: "soma-groovesalad", name: "Groove Salad", by: "SomaFM", place: "San Francisco, USA", blurb: "a nicely chilled plate of ambient / downtempo beats and grooves", tags: ["ambient", "electronic"], home: "https://somafm.com/groovesalad/", freq: 1353 },
  { id: "soma-spacestation", name: "Space Station Soma", by: "SomaFM", place: "San Francisco, USA", blurb: "tune in, turn on, space out. spaced-out ambient & mid-tempo electronica", tags: ["ambient", "electronic"], home: "https://somafm.com/spacestation/", freq: 1008 },
  { id: "soma-defcon", name: "DEF CON Radio", by: "SomaFM", place: "San Francisco, USA", blurb: "music for hacking. the DEF CON year-round channel", tags: ["electronic"], home: "https://somafm.com/defcon/", freq: 1226 },
  { id: "soma-fluid", name: "Fluid", by: "SomaFM", place: "San Francisco, USA", blurb: "drown in the electronic sound of instrumental hiphop, future soul & liquid trap", tags: ["electronic"], home: "https://somafm.com/fluid/", freq: 1566 },
  { id: "soma-lush", name: "Lush", by: "SomaFM", place: "San Francisco, USA", blurb: "sensuous and mellow vocals, mostly female, with an electronic influence", tags: ["electronic", "chill"], home: "https://somafm.com/lush/", freq: 1902 },
  { id: "soma-illstreet", name: "Illinois Street Lounge", by: "SomaFM", place: "San Francisco, USA", blurb: "classic bachelor pad, playful exotica & vintage music of tomorrow", tags: ["lounge"], home: "https://somafm.com/illstreet/", freq: 1546 },
  { id: "soma-tikitime", name: "Tiki Time", by: "SomaFM", place: "San Francisco, USA", blurb: "exotica, hawaiian & surf for your tiki bar", tags: ["lounge"], home: "https://somafm.com/tikitime/", freq: 1434 },
  { id: "soma-sf1033", name: "SF 10-33", by: "SomaFM", place: "San Francisco, USA", blurb: "ambient music mixed with the sounds of San Francisco public safety radio traffic", tags: ["ambient"], home: "https://somafm.com/sf1033/", freq: 1802 },
  { id: "soma-synphaera", name: "Synphaera Radio", by: "SomaFM", place: "San Francisco, USA", blurb: "modern electronic ambient & space music from Synphaera Records", tags: ["ambient", "electronic"], home: "https://somafm.com/synphaera/", freq: 1261 },
  { id: "soma-n5md", name: "n5MD Radio", by: "SomaFM", place: "San Francisco, USA", blurb: "emotional experiments in sound, from the n5MD label", tags: ["ambient", "electronic"], home: "https://somafm.com/n5md/", freq: 1878 },
  { id: "fip", name: "FIP", by: "Radio France", place: "Paris, France", blurb: "Radio France's eclectic, ad-free music station", tags: ["eclectic", "public"], home: "https://www.radiofrance.fr/fip", freq: 1652 },
  { id: "fip-jazz", name: "FIP Jazz", by: "FIP", place: "Paris, France", blurb: "the jazz webradio", tags: ["jazz", "public"], home: "https://www.radiofrance.fr/fip/radio-jazz", freq: 1104 },
  { id: "fip-groove", name: "FIP Groove", by: "FIP", place: "Paris, France", blurb: "the groove webradio: funk, soul, hip-hop", tags: ["eclectic", "public", "soul"], home: "https://www.radiofrance.fr/fip/radio-groove", freq: 1515 },
  { id: "fip-electro", name: "FIP Electro", by: "FIP", place: "Paris, France", blurb: "the electronic webradio", tags: ["electronic", "public"], home: "https://www.radiofrance.fr/fip/radio-electro", freq: 1463 },
  { id: "fip-monde", name: "FIP Monde", by: "FIP", place: "Paris, France", blurb: "the world music webradio", tags: ["eclectic", "public", "world"], home: "https://www.radiofrance.fr/fip/radio-monde", freq: 1548 },
  { id: "fip-rock", name: "FIP Rock", by: "FIP", place: "Paris, France", blurb: "the rock webradio", tags: ["eclectic", "public", "rock"], home: "https://www.radiofrance.fr/fip/radio-rock", freq: 1072 },
  { id: "francemusique", name: "France Musique", by: "Radio France", place: "Paris, France", blurb: "classical & jazz from Radio France", tags: ["classical", "jazz", "public"], home: "https://www.radiofrance.fr/francemusique", freq: 1533 },
  { id: "bbc1", name: "BBC Radio 1", by: "BBC", place: "London, UK", blurb: "new pop, dance & the UK charts", tags: ["public", "pop"], home: "https://www.bbc.co.uk/sounds/play/live/bbc_radio_one", freq: 1469 },
  { id: "bbc2", name: "BBC Radio 2", by: "BBC", place: "London, UK", blurb: "pop, classics & specialist shows", tags: ["public", "pop"], home: "https://www.bbc.co.uk/sounds/play/live/bbc_radio_two", freq: 1470 },
  { id: "bbc6", name: "BBC Radio 6 Music", by: "BBC", place: "London, UK", blurb: "alternative music, past & present", tags: ["public", "eclectic"], home: "https://www.bbc.co.uk/sounds/play/live/bbc_6music", freq: 1474 },
  { id: "bbcws", name: "BBC World Service", by: "BBC", place: "London, UK", blurb: "news & programmes from around the world", tags: ["news", "public"], home: "https://www.bbc.co.uk/sounds/play/live/bbc_world_service", freq: 1166 },
  { id: "rp-main", name: "Radio Paradise", by: "Radio Paradise", place: "Paradise, USA", blurb: "the original listener-supported eclectic mix", tags: ["eclectic"], home: "https://radioparadise.com/", freq: 1227 },
  { id: "rp-mellow", name: "Radio Paradise Mellow", by: "Radio Paradise", place: "Paradise, USA", blurb: "the mellow mix", tags: ["eclectic", "chill"], home: "https://radioparadise.com/", freq: 1748 },
  { id: "rp-global", name: "Radio Paradise Global", by: "Radio Paradise", place: "Paradise, USA", blurb: "the global mix", tags: ["eclectic", "world"], home: "https://radioparadise.com/", freq: 1285 },
  { id: "plaza", name: "Nightwave Plaza", blurb: "online vaporwave radio", tags: ["electronic", "vaporwave", "chill"], home: "https://plaza.one/", freq: 1333 },
  { id: "nectarine", name: "Nectarine", blurb: "demoscene & tracker music radio", tags: ["electronic", "demoscene"], home: "https://scenestream.net/", freq: 1726 },
  { id: "dogglounge", name: "Dogglounge", blurb: "deep house radio since 2003", tags: ["electronic", "house"], home: "https://dogglounge.com/", freq: 1528 },
  { id: "frisky-chill", name: "FRISKY Chill", by: "FRISKY", blurb: "chillout & downtempo", tags: ["electronic", "chill"], home: "https://frisky.fm/", freq: 1526 },
  { id: "frisky-deep", name: "FRISKY Deep", by: "FRISKY", blurb: "the deeper side of FRISKY", tags: ["electronic", "house"], home: "https://frisky.fm/", freq: 1200 },
  { id: "hirschmilch", name: "Hirschmilch Chillout", place: "Germany", blurb: "chillout, downtempo & ambient", tags: ["electronic", "ambient", "chill"], home: "https://hirschmilch.de/", freq: 1883 },
  { id: "ahfm", name: "AH.FM", blurb: "AfterHours FM: trance, 24/7", tags: ["electronic", "trance"], home: "https://ah.fm/", freq: 1228 },
  { id: "thirdrock", name: "NASA Third Rock Radio", blurb: "rock, indie & alternative with NASA news", tags: ["eclectic", "rock"], home: "https://www.thirdrockradio.net/", freq: 1255 },
  { id: "shonan", name: "Shonan Beach FM", place: "Zushi, Japan", blurb: "community FM from the Shonan coast", tags: ["japanese", "community"], home: "https://www.beachfm.co.jp/", freq: 1052 },
  { id: "cpr-news", name: "CPR News", by: "Colorado Public Radio", place: "Denver, USA", blurb: "Colorado Public Radio news", tags: ["news", "public"], home: "https://www.cpr.org/", freq: 1028 },
  { id: "krcc", name: "KRCC 91.5", by: "Colorado Public Radio", place: "Colorado Springs, USA", blurb: "CPR for southern Colorado", tags: ["public", "news"], home: "https://www.cpr.org/krcc/", freq: 1376 },
  { id: "kafm", name: "KAFM 88.1", place: "Grand Junction, USA", blurb: "community radio for western Colorado", tags: ["community", "eclectic"], home: "https://kafmradio.org/", freq: 1973 },
]

const BY_ID = new Map(STATIONS.map(station => [station.id, station]))
const USED_FREQ = new Set(STATIONS.map(station => station.freq))

/** Same hash the dial uses. VV 1000 … VV 1999. */
export function vvHashFreq(id: string): number {
  let h = 5381
  for (const c of id) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0
  return 1000 + (h % 1000)
}

function assignFreq(id: string): number {
  let freq = vvHashFreq(id)
  while (USED_FREQ.has(freq)) freq = freq >= 1999 ? 1000 : freq + 1
  return freq
}

/** The site itself, when the paste has no station hash. */
export const VV_DIAL: VvStation = {
  id: '',
  name: 'VVORLDWIDE',
  blurb: 'a tasty selection of streams',
  tags: [],
  home: 'https://vvorldwide.com/',
  freq: 0,
}

export function isVvorldwideUrl(url: string): boolean {
  return vvorldwideHash(url) != null
}

/** Hash fragment, or '' for the bare dial. Null when it is not their site. */
export function vvorldwideHash(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (host !== 'vvorldwide.com') return null
    return decodeURIComponent(parsed.hash.replace(/^#/, '')).trim().replace(/^\/+/, '')
  } catch {
    return null
  }
}

function unknownStation(id: string): VvStation {
  const name = id
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase())
  return {
    id,
    name: name || id,
    blurb: '',
    tags: [],
    freq: assignFreq(id),
  }
}

/** Station card for a vvorldwide URL. Unknown hashes still get a dial number. */
export function vvorldwideStationFromUrl(url: string): VvStation | null {
  const id = vvorldwideHash(url)
  if (id == null) return null
  if (!id) return VV_DIAL
  return BY_ID.get(id) ?? unknownStation(id)
}

/** "VV 1868 · Rinse FM · Bristol, UK" — the line under the station name. */
export function vvStationMeta(station: VvStation): string {
  if (!station.freq) return 'the dial'
  const parts = [`VV ${station.freq}`]
  if (station.by && station.by !== station.name) parts.push(station.by)
  if (station.place) parts.push(station.place)
  return parts.join(' · ')
}

export function vvStationTuneUrl(station: VvStation): string {
  return station.id ? `https://vvorldwide.com/#${station.id}` : 'https://vvorldwide.com/'
}
