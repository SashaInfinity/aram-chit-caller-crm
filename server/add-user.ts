// npm run server:user -- "Name" owner|manager|caller|auditor     (the password is asked for, never passed as an argument)
import { mkdirSync } from 'node:fs'
import { createInterface } from 'node:readline'
import type { Role } from '../src/core/types.ts'
import { Store } from './app.ts'

const [name, role] = process.argv.slice(2)
if (!name || !['owner', 'manager', 'caller', 'auditor'].includes(role)) { console.error('Usage: npm run server:user -- "Name" owner|manager|caller|auditor'); process.exit(1) }
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY })
process.stdout.write('Password (12 characters or more): ')
if (process.stdin.isTTY) (rl as unknown as { _writeToOutput: () => void })._writeToOutput = () => {} // don't echo it
rl.once('line', (password) => {
  rl.close(); mkdirSync('data', { recursive: true })
  try { new Store(process.env.ARAM_DB ?? 'data/aram.sqlite').addUser(name.trim(), role as Role, password); console.log(`\nAdded ${name} (${role}).`) } catch (e) { console.error(`\n${(e as Error).message}`); process.exitCode = 1 }
})
