import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { sep } from 'node:path'
import process from 'node:process'
import { clearTimeout, setTimeout as scheduleTimeout } from 'node:timers'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const productionOrigin = 'https://studio.yunyoujun.cn'

async function reservePort() {
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  if (!address || typeof address === 'string')
    throw new Error('Failed to reserve a production smoke-test port')
  return address.port
}

async function expectStatus(origin, path, expectedStatus, init) {
  const response = await fetch(`${origin}${path}`, {
    ...init,
    signal: AbortSignal.timeout(5_000),
  })
  if (response.status !== expectedStatus) {
    const body = await response.text()
    throw new Error(`${path} returned ${response.status}; expected ${expectedStatus}: ${body}`)
  }
  return response
}

async function stopServer(server) {
  if (server.exitCode !== null)
    return
  await new Promise((resolve) => {
    const timeout = scheduleTimeout(() => server.kill('SIGKILL'), 2_000)
    server.once('exit', () => {
      clearTimeout(timeout)
      resolve()
    })
    server.kill('SIGTERM')
  })
}

const serverDirectory = new URL('../.output/server/', import.meta.url)
const serverRequire = createRequire(new URL('index.mjs', serverDirectory))
const bundledModules = `${fileURLToPath(new URL('node_modules', serverDirectory))}${sep}`
if (!serverRequire.resolve('@cloudbase/js-sdk').startsWith(bundledModules)
  || typeof serverRequire('@cloudbase/js-sdk').init !== 'function') {
  throw new Error('Production bundle could not load the packaged CloudBase SDK')
}

const port = await reservePort()
const origin = `http://127.0.0.1:${port}`
const output = []
const server = spawn(process.execPath, ['.output/server/index.mjs'], {
  env: {
    ...process.env,
    HOST: '127.0.0.1',
    NODE_ENV: 'production',
    NUXT_APP_SECRET: randomBytes(32).toString('base64'),
    PORT: String(port),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})

for (const stream of [server.stdout, server.stderr])
  stream.on('data', chunk => output.push(String(chunk)))

try {
  let loginResponse
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (server.exitCode !== null)
      throw new Error(`Production server exited early with ${server.exitCode}`)
    try {
      loginResponse = await fetch(`${origin}/login`, { signal: AbortSignal.timeout(1_000) })
      break
    }
    catch {
      await delay(100)
    }
  }

  if (!loginResponse || loginResponse.status !== 200)
    throw new Error('Production login page did not become ready')
  if (!(await loginResponse.text()).includes('YunYouJun Studio'))
    throw new Error('Production login page did not render the Studio shell')

  await expectStatus(origin, '/api/session/dev-login', 404)
  await expectStatus(origin, '/api/workbench', 401)
  await expectStatus(origin, '/api/campaigns/private-test', 401)
  await expectStatus(origin, '/api/campaigns/private-test/master/import', 401, { method: 'POST', headers: { origin: productionOrigin } })
  await expectStatus(origin, '/api/session/login', 403, {
    body: '{}',
    headers: { 'content-type': 'application/json', 'origin': 'https://example.com' },
    method: 'POST',
  })
  await expectStatus(origin, '/api/session/login', 400, {
    body: '{}',
    headers: { 'content-type': 'application/json', 'origin': productionOrigin },
    method: 'POST',
  })

  console.log(`Production server smoke test passed on Node ${process.version}`)
}
catch (error) {
  process.stderr.write(output.join(''))
  throw error
}
finally {
  await stopServer(server)
}
