/**
 * Dev only: reach the Neon database when the network blocks port 5432.
 *
 * Some networks (guest Wi-Fi, hotels) only let web ports out. Neon also
 * answers on 443, as a WebSocket that carries the same Postgres
 * conversation. This opens a local port, forwards every connection made
 * to it through that WebSocket, and then runs the command it is given
 * with the database addresses pointed at the local port.
 *
 *   node scripts/dev-db-tunnel.mjs npx next dev -p 3000
 *
 * Nothing is stored and no app code changes: only the child process
 * sees the rewritten addresses. Needs Node 22+ (built-in WebSocket).
 */

import net from 'node:net'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'

const LOCAL_PORT = Number(process.env.DB_TUNNEL_PORT || 5433)

/** `.env` then `.env.local`, the way Next reads them, without printing anything. */
function readEnv() {
  const out = {}
  for (const file of ['.env', '.env.local']) {
    let text = ''
    try {
      text = readFileSync(file, 'utf8')
    } catch {
      continue
    }
    for (const line of text.split('\n')) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (!match) continue
      out[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
    }
  }
  return out
}

const env = { ...readEnv(), ...process.env }
const KEYS = ['DATABASE_URL', 'DATABASE_URL_UNPOOLED']
const hosts = new Map()
const rewritten = {}
let nextPort = LOCAL_PORT

for (const key of KEYS) {
  if (!env[key]) continue
  const url = new URL(env[key])
  if (!hosts.has(url.hostname)) hosts.set(url.hostname, nextPort++)
  // Postgres runs in the clear inside the tunnel; the WebSocket itself is TLS.
  url.searchParams.set('sslmode', 'disable')
  url.searchParams.delete('channel_binding')
  const remote = url.hostname
  url.hostname = '127.0.0.1'
  url.port = String(hosts.get(remote))
  rewritten[key] = url.toString()
}

if (!hosts.size) {
  console.error('dev-db-tunnel: no DATABASE_URL found in .env')
  process.exit(1)
}

for (const [host, port] of hosts) {
  net.createServer(socket => {
    const ws = new WebSocket(`wss://${host}/v2?address=${encodeURIComponent(`${host}:5432`)}`)
    ws.binaryType = 'arraybuffer'
    const waiting = []
    let open = false
    socket.on('data', chunk => (open ? ws.send(chunk) : waiting.push(chunk)))
    ws.onopen = () => {
      open = true
      for (const chunk of waiting) ws.send(chunk)
    }
    ws.onmessage = event => socket.write(Buffer.from(event.data))
    ws.onclose = () => socket.destroy()
    ws.onerror = () => socket.destroy()
    socket.on('close', () => ws.close())
    socket.on('error', () => ws.close())
  }).listen(port, '127.0.0.1', () => {
    console.log(`dev-db-tunnel: 127.0.0.1:${port} → ${host} over 443`)
  })
}

const [command, ...args] = process.argv.slice(2)
if (command) {
  const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, ...rewritten } })
  child.on('exit', code => process.exit(code ?? 0))
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
}
