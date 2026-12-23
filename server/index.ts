import { existsSync, mkdirSync } from 'node:fs'
import { createApp, Store } from './app.ts'

mkdirSync('data', { recursive: true })
const store = new Store(process.env.ARAM_DB ?? 'data/aram.sqlite')
if (!store.state()) { console.error('No users yet. Create the owner first:  npm run server:user -- "Name" owner'); process.exit(1) }
if (!existsSync('dist-server/index.html')) { console.error('Build the client first:  npm run build:server'); process.exit(1) }
const host = process.env.HOST ?? '127.0.0.1', port = Number(process.env.PORT ?? 8787), secureCookie = process.env.SECURE_COOKIE === '1'
if (host !== '127.0.0.1' && !secureCookie) console.warn('Warning: reachable from other computers without SECURE_COOKIE=1. Put it behind HTTPS first.')
createApp(store, 'dist-server', { secureCookie }).listen(port, host, () => console.log(`Aram Call Desk is running at http://${host}:${port}`))
