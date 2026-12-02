import * as ExpoCrypto from 'expo-crypto'

/**
 * Hermes/React Native doesn't ship Web Crypto. LiveStore (via nanoid) needs
 * `crypto.getRandomValues`, so we back it with expo-crypto's native CSPRNG.
 * Must run before any LiveStore module is evaluated (see /index.ts).
 */
const g = globalThis as { crypto?: Partial<Crypto> }
g.crypto ??= {}
g.crypto.getRandomValues ??= ExpoCrypto.getRandomValues as Crypto['getRandomValues']
g.crypto.randomUUID ??= ExpoCrypto.randomUUID as Crypto['randomUUID']
