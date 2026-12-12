// Live fleet readout from the public Hyades metrics endpoint (cached upstream, refreshed every 30s).
// The endpoint only allows the production origins, so local dev/preview goes through the Vite proxy.

type Reading = { value: number | null; state?: string }
type Check = { name?: string; status?: string; state?: string }
type Overview = {
  schemaVersion: number
  stale?: boolean
  updatedAt?: string
  fleet: Record<string, Reading | undefined>
  checks: Check[]
}
type Status = 'operational' | 'degraded' | 'down' | 'unknown'

const METRICS = ['cpuPercent', 'memoryPercent', 'storagePercent', 'availabilityPercent'] as const
const REFRESH_MS = 30_000

const isLocalPreview = ['localhost', '127.0.0.1'].includes(location.hostname)
const metricsUrl = isLocalPreview ? '/__metrics' : 'https://metrics.iancoutinho.net/v1/overview.json'

function normalizeStatus(check: Check): Status {
  const status = String(check.status ?? 'unknown').toLowerCase()
  if (status === 'operational' || status === 'degraded') return status
  if (status === 'down' || status === 'failed') return 'down'
  return 'unknown'
}

function fleetStatus(statuses: Status[]): Status {
  if (statuses.includes('down')) return 'down'
  if (statuses.includes('degraded')) return 'degraded'
  if (statuses.length > 0 && statuses.every((status) => status === 'operational')) return 'operational'
  return 'unknown'
}

function formatTime(value: string | undefined) {
  const date = new Date(value ?? '')
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

export function initMetrics() {
  const statusEl = document.getElementById('metrics-status')
  const checksEl = document.getElementById('service-checks')
  const dot = document.getElementById('fleet-dot')
  if (!statusEl || !checksEl || !dot) return

  let hasLoaded = false
  let inFlight = false

  const renderMetric = (key: string, reading: Reading | undefined) => {
    const valueEl = document.querySelector<HTMLElement>(`[data-metric="${key}"] [data-value]`)
    if (!valueEl) return false
    const number = reading?.value == null ? NaN : Number(reading.value)
    if (!Number.isFinite(number)) {
      valueEl.textContent = '—'
      return reading?.state === 'fresh'
    }
    const digits = key === 'availabilityPercent' ? 2 : 1
    valueEl.textContent = new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(number)
    return reading?.state === 'fresh'
  }

  const load = async () => {
    if (inFlight || document.hidden) return
    inFlight = true
    try {
      const response = await fetch(metricsUrl, { mode: 'cors', cache: 'no-store' })
      if (!response.ok) throw new Error(`Metrics endpoint returned ${response.status}`)
      const payload = (await response.json()) as Overview
      if (payload.schemaVersion !== 1 || !payload.fleet || !Array.isArray(payload.checks)) {
        throw new Error('Unexpected metrics response format')
      }

      const metricsFresh = METRICS.map((key) => renderMetric(key, payload.fleet[key])).every(Boolean)
      const statuses = payload.checks.map(normalizeStatus)
      const checksFresh = payload.checks.every((check) => check.state === 'fresh')
      const up = statuses.filter((status) => status === 'operational').length
      const fresh = !payload.stale && metricsFresh && checksFresh
      const time = formatTime(payload.updatedAt)

      dot.dataset.status = fleetStatus(statuses)
      checksEl.textContent = statuses.length
        ? `${up}/${statuses.length} public checks operational`
        : 'No public checks configured'
      statusEl.textContent = `${fresh ? 'Live' : 'Cached'}${time ? ` · updated ${time}` : ''}`
      hasLoaded = true
    } catch {
      // Keep the last good readings on screen; the strip is a bonus, not a dependency.
      statusEl.textContent = hasLoaded ? 'Refresh delayed · showing last readings' : 'Live metrics unavailable'
      if (!hasLoaded) {
        dot.dataset.status = 'unknown'
        checksEl.textContent = 'Checks unavailable'
      }
    } finally {
      inFlight = false
    }
  }

  load()
  window.setInterval(load, REFRESH_MS)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) load()
  })
}
