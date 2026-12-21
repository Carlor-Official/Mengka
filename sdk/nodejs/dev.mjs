// Explicit, local development only. Each instance owns a single external plugin.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { realpathSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const extensions = ['.js', '.mjs', '.cjs']
function snapshot(directory, result = []) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    if (item.name.startsWith('.') || ['node_modules', 'data', 'logs'].includes(item.name)) continue
    const path = join(directory, item.name)
    if (item.isDirectory()) snapshot(path, result)
    else if (item.isFile() && extensions.includes(extname(path))) {
      const stat = statSync(path, { bigint: true })
      result.push(path, String(stat.mtimeNs), String(stat.size))
    }
  }
  return result.join('\0')
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill()
  const timer = setTimeout(() => child.kill('SIGKILL'), 2000)
  try { await exited } finally { clearTimeout(timer) }
}

export async function watchPlugin(entry, args = [], { signal, interval = 300 } = {}) {
  if (process.env.MENGKA_PLUGIN_CONNECTION_FILE) throw Error('Watch mode cannot run inside managed IPC')
  const file = realpathSync(entry)
  if (!statSync(file).isFile() || !extensions.includes(extname(file))) throw Error('Expected a Node.js plugin entry file')
  const cwd = dirname(file)
  let child, previous
  try {
    while (!signal?.aborted) {
      try {
        const current = snapshot(cwd)
        if (current !== previous) {
          await stop(child)
          if (signal?.aborted) return
          previous = current
          child = spawn(process.execPath, [file, ...args], { cwd, stdio: 'inherit' })
          await once(child, 'spawn')
        }
      } catch (err) {
        if (err.code !== 'ENOENT') throw err // an editor may temporarily move a file
      }
      await sleep(interval)
    }
  } finally { await stop(child) }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Usage: node dev.mjs path/to/plugin.mjs')
  const controller = new AbortController()
  for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => controller.abort())
  await watchPlugin(process.argv[2], process.argv.slice(3), { signal: controller.signal })
}
