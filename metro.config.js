// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config')
const { addLiveStoreDevtoolsMiddleware } = require('@livestore/devtools-expo')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// nanoid@5 (used by LiveStore) only exposes a `browser` export condition besides its
// Node build (`node:crypto`). Resolve it to the browser build on native platforms;
// `crypto.getRandomValues` is polyfilled in src/polyfills.ts.
const upstreamResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = upstreamResolveRequest ?? context.resolveRequest
  if (moduleName === 'nanoid' && platform !== 'web') {
    return resolve({ ...context, unstable_conditionNames: [...context.unstable_conditionNames, 'browser'] }, moduleName, platform)
  }
  return resolve(context, moduleName, platform)
}

// LiveStore devtools: press `shift + m` in the Expo CLI and pick "LiveStore Devtools".
addLiveStoreDevtoolsMiddleware(config, {
  schemaPath: './src/livestore/schema.ts',
  viteConfig: (viteConfig) => {
    viteConfig.server.fs ??= {}
    viteConfig.server.fs.strict = false
    viteConfig.optimizeDeps ??= {}
    viteConfig.optimizeDeps.force = true
    return viteConfig
  },
})

module.exports = config
