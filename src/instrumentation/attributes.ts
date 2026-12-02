/**
 * Telemetry privacy guard. Only primitive values with safe keys are forwarded,
 * strings are truncated to Measure's 256-char limit, and keys that could carry
 * financial or personal data are dropped even if a caller passes them by mistake.
 */

export type TelemetryValue = string | number | boolean
export type TelemetryAttributes = Record<string, TelemetryValue | null | undefined>

const KEY_PATTERN = /^[A-Za-z0-9_-]{1,256}$/
const BLOCKED_KEY = /(amount|price|cost|total_minor|title|description|name|email|phone|note)/i

export const sanitizeAttributes = (attrs: TelemetryAttributes | undefined): Record<string, TelemetryValue> => {
  const out: Record<string, TelemetryValue> = {}
  if (!attrs) return out
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue
    if (!KEY_PATTERN.test(key) || BLOCKED_KEY.test(key)) continue
    if (typeof value === 'string') out[key] = value.slice(0, 256)
    else if (typeof value === 'number') {
      if (Number.isFinite(value)) out[key] = Math.round(value * 1000) / 1000
    } else if (typeof value === 'boolean') out[key] = value
  }
  return out
}
