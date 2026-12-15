// Stack: Vitest | File: probe/vitest.probe.config.ts
// Runs the "after" two-device probe against the real backend. The project's own Vitest settings
// replace the app id and key with test values, so the probe needs this separate config.
import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { environment: 'node', include: ['src/lib/after-probe.test.ts'] } })
