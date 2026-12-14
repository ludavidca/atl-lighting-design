const emulatorProject = process.env.ATL_EMULATOR_PROJECT ?? ''
const emulatorPorts = process.env.ATL_EMULATOR_PORTS ?? '9099,5001,9199'

export default defineNuxtConfig({
  vite: {
    define: {
      'import.meta.env.ATL_EMULATOR_PROJECT': JSON.stringify(emulatorProject),
      'import.meta.env.ATL_EMULATOR_PORTS': JSON.stringify(emulatorPorts),
    },
  },
  routeRules: { '/admin/**': { ssr: false } },
  prerender: { routes: ['/admin'] },
})
