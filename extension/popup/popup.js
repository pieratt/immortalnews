const el = {
  version: document.getElementById('version'),
  status: document.getElementById('status'),
  tabs: document.getElementById('tabs'),
  tabList: document.getElementById('tab-list'),
  postPage: document.getElementById('post-page'),
  postAll: document.getElementById('post-all'),
  open: document.getElementById('open-site'),
}

let origin = 'https://wvrld.com'
let pageTab = null
let postable = []

function hostPath(url) {
  try {
    const parsed = new URL(url)
    return `${parsed.host}${parsed.pathname}`.replace(/\/$/, '')
  } catch {
    return url
  }
}

function setStatus(text, faded) {
  el.status.hidden = !text
  el.status.textContent = text || ''
  el.status.className = faded ? 'status is-faded' : 'status'
}

function fileFailure(result) {
  const error = String(result?.error || '')
  if (!result) return 'Reload the wvrld extension, then try again.'
  if (error === 'unsupported_url') {
    return 'That tab isn’t a YouTube, X, Instagram, Spotify, or Amazon link.'
  }
  if (error === 'empty_links') return 'That link didn’t resolve.'
  if (/message port closed|receiving end does not exist|extension context/i.test(error)) {
    return 'Reload the wvrld extension, then try again.'
  }
  if (/failed to fetch|network|load failed/i.test(error)) return 'Couldn’t reach wvrld — try again.'
  return 'Could not file that link — try again.'
}

function renderTabs(tabs) {
  el.tabList.replaceChildren()
  if (!tabs.length) {
    el.tabs.hidden = true
    return
  }
  el.tabs.hidden = false
  for (const tab of tabs) {
    const row = document.createElement('li')
    const kind = document.createElement('span')
    kind.className = 'kind'
    kind.textContent = tab.label || ''
    if (tab.id === pageTab?.id) {
      const here = document.createElement('span')
      here.className = 'here'
      here.textContent = 'this page'
      kind.append(here)
    }
    const title = document.createElement('span')
    title.className = 'title'
    title.textContent = tab.title || hostPath(tab.url)
    title.title = tab.url
    row.append(kind, title)
    el.tabList.append(row)
  }
}

function rememberFiled(result) {
  if (typeof result?.id !== 'number') return
  el.open.textContent = 'Open on wvrld'
  el.open.dataset.href = `${result.origin || origin}/quote/${result.id}`
}

async function postUrls(urls, button) {
  const posts = [el.postPage, el.postAll]
  const labels = new Map(posts.map(node => [node, node.textContent]))
  for (const node of posts) node.disabled = true
  const many = urls.length > 1
  let filed = 0
  try {
    for (const url of urls) {
      button.textContent = many ? `Filing ${filed + 1} of ${urls.length}` : 'Filing…'
      const result = await chrome.runtime.sendMessage({ type: 'wvrld/add', url })
      if (result?.error === 'login_required') {
        setStatus('Sign in on wvrld, then try again.')
        return
      }
      if (!result?.ok) {
        setStatus(fileFailure(result))
        return
      }
      filed += 1
      rememberFiled(result)
    }
    setStatus(filed === 1 ? 'Filed in the record' : `Filed ${filed} in the record`)
    button.textContent = filed === 1 ? 'Filed' : `Filed ${filed}`
    labels.set(button, button.textContent)
  } catch (error) {
    setStatus(error?.message || 'Extension not ready')
  } finally {
    for (const node of posts) {
      node.disabled = false
      node.textContent = labels.get(node)
    }
  }
}

async function boot() {
  el.open.addEventListener('click', () => {
    chrome.tabs.create({ url: el.open.dataset.href || `${origin}/` })
  })
  el.postPage.addEventListener('click', () => {
    if (!pageTab?.url) return
    postUrls([pageTab.url], el.postPage)
  })
  el.postAll.addEventListener('click', () => {
    const urls = postable.map(tab => tab.url).filter(Boolean)
    if (!urls.length) return
    postUrls(urls, el.postAll)
  })

  try {
    const ping = await chrome.runtime.sendMessage({ type: 'wvrld/ping' })
    if (ping?.version) el.version.textContent = `v${ping.version}`

    const session = await chrome.runtime.sendMessage({ type: 'wvrld/session' })
    if (session?.origin) origin = session.origin

    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
    const listed = await chrome.runtime.sendMessage({ type: 'wvrld/get-tabs' })
    const tabs = listed?.ok ? listed.tabs : []
    pageTab = tabs.find(tab => tab.id === active?.id) || null
    postable = pageTab
      ? [pageTab, ...tabs.filter(tab => tab.id !== pageTab.id)]
      : tabs

    renderTabs(postable)

    const allIsDistinct = postable.length > 1 || (postable.length === 1 && !pageTab)
    el.postPage.hidden = !pageTab
    el.postAll.hidden = !allIsDistinct

    if (!postable.length) {
      setStatus('Nothing open to post. YouTube, X, Instagram, Spotify, and Amazon tabs show up here.', true)
    } else if (session?.signedIn === false) {
      setStatus('Sign in on wvrld to file these tabs.')
    }
  } catch (error) {
    setStatus(error?.message || 'extension not ready')
    el.postPage.hidden = true
    el.postAll.hidden = true
  }
}

boot()
