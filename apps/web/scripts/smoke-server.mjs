import { spawn } from 'node:child_process'
import { request as httpRequest } from 'node:http'
import { createServer } from 'node:net'
import process from 'node:process'
import { clearTimeout, setTimeout as scheduleTimeout } from 'node:timers'
import { setTimeout as delay } from 'node:timers/promises'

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

const port = await reservePort()
const origin = `http://127.0.0.1:${port}`
const output = []
const server = spawn(process.execPath, ['.output/server/index.mjs'], {
  env: {
    ...process.env,
    HOST: '127.0.0.1',
    NODE_ENV: 'production',
    NUXT_STUDIO_CONTENT_DRIVER: 'memory',
    NUXT_STUDIO_STORAGE_DRIVER: 'memory',
    PORT: String(port),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})

for (const stream of [server.stdout, server.stderr])
  stream.on('data', chunk => output.push(String(chunk)))

try {
  let homeResponse
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null)
      throw new Error(`Studio server exited early with ${server.exitCode}`)
    try {
      homeResponse = await fetch(`${origin}/`, { signal: AbortSignal.timeout(5_000) })
      break
    }
    catch {
      await delay(250)
    }
  }

  if (!homeResponse || homeResponse.status !== 200)
    throw new Error('Studio home page did not become ready')
  if (!(await homeResponse.text()).includes('YunYouJun Studio'))
    throw new Error('Studio home page did not render the Studio shell')

  const workbenchResponse = await expectStatus(origin, '/api/workbench', 200)
  const workbench = await workbenchResponse.json()
  if (!workbench?.sync?.ready || workbench.sync.driver !== 'memory')
    throw new Error(`Unexpected workbench sync payload: ${JSON.stringify(workbench?.sync)}`)

  await expectStatus(origin, '/api/campaigns', 403, {
    body: '{}',
    headers: { 'content-type': 'application/json', 'origin': 'https://example.com' },
    method: 'POST',
  })

  const nonLoopbackHostStatus = await new Promise((resolve, reject) => {
    const req = httpRequest({
      headers: { host: 'evil.example.com' },
      hostname: '127.0.0.1',
      method: 'GET',
      path: '/api/workbench',
      port,
    }, (res) => {
      res.resume()
      res.on('end', () => resolve(res.statusCode))
    })
    req.on('error', reject)
    req.setTimeout(5_000, () => req.destroy(new Error('Timed out checking Host header guard')))
    req.end()
  })
  if (nonLoopbackHostStatus !== 403)
    throw new Error(`/api/workbench with non-loopback Host returned ${nonLoopbackHostStatus}; expected 403`)

  console.log(`Studio server smoke test passed on Node ${process.version}`)
}
catch (error) {
  process.stderr.write(output.join(''))
  throw error
}
finally {
  await stopServer(server)
}
