import { Measure, MeasureConfig } from '@measuresh/react-native'

/**
 * Measure bootstrap. Native SDKs are initialised by the Expo config plugin
 * (MainApplication / AppDelegate). `Measure.init` wires up the JS layer:
 * JS crash + unhandled-promise capture, custom events, spans, screen views.
 */

let ready = false
let readyPromise: Promise<boolean> | null = null

export const initMeasure = (): Promise<boolean> => {
  if (readyPromise) return readyPromise
  readyPromise = Measure.init({ config: new MeasureConfig({ enableLogging: __DEV__, autoStart: true }) })
    .then(() => {
      ready = true
      return true
    })
    .catch((error: unknown) => {
      // Missing native module (e.g. Expo Go) or missing credentials: the app keeps working without telemetry.
      console.warn('[measure] init failed, telemetry disabled', error)
      return false
    })
  return readyPromise
}

export const isMeasureReady = () => ready

/** Runs `fn` now if Measure is ready, or once it becomes ready. Never throws. */
export const whenMeasureReady = (fn: () => void) => {
  const run = () => {
    try {
      fn()
    } catch (error) {
      if (__DEV__) console.warn('[measure] call failed', error)
    }
  }
  if (ready) run()
  else void initMeasure().then((ok) => ok && run())
}

/** Epoch ms on Measure's clock once initialised; Date.now() before that (same epoch). */
export const measureNow = (): number => (ready ? Measure.getCurrentTime() : Date.now())
