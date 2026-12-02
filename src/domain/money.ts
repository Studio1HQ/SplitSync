/**
 * All money is stored as integer minor units (paise). Floats never touch the ledger.
 */

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
const inrCompact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export const formatMinor = (minor: number): string => inr.format(minor / 100)

/** Whole-rupee display for headline numbers. */
export const formatMinorCompact = (minor: number): string => inrCompact.format(Math.round(minor / 100))

/**
 * Parses user input like "1,250.5" into paise without floating point arithmetic.
 * Returns null for invalid or non-positive input.
 */
export const parseToMinor = (input: string): number | null => {
  const cleaned = input.replace(/[,\s₹]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null
  const [rupees = '0', paise = ''] = cleaned.split('.')
  const minor = Number(rupees) * 100 + Number(paise.padEnd(2, '0') || '0')
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null
}

export const minorToInput = (minor: number): string => {
  const rupees = Math.floor(minor / 100)
  const paise = minor % 100
  return paise === 0 ? String(rupees) : `${rupees}.${String(paise).padStart(2, '0')}`
}
