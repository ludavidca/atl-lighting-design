const port = (name: string, fallback: number) => Number(process.env[name] ?? fallback)

export const PREVIEW_PORT = port('E2E_PORT', 4173)
export const DEV_PORT = port('E2E_DEV_PORT', 3100)
export const PREVIEW = `http://localhost:${PREVIEW_PORT}`
export const DEV = `http://localhost:${DEV_PORT}`
