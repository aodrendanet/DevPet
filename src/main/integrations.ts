// Cycle de vie du serveur local (voir integrations/local-server.ts) selon les réglages.
import { randomBytes } from 'node:crypto'
import type { IntegrationSettings } from '@shared/types'
import { type GetRoute, LocalServer, type ServerEvent } from '../integrations/local-server'

export const newToken = (): string => randomBytes(24).toString('hex')

export class Integrations {
  private server: LocalServer | null = null
  private applied: IntegrationSettings | null = null
  /** Dernière erreur (port pris…), affichée dans Settings. */
  error: string | null = null

  constructor(
    private readonly onEvent: (event: ServerEvent) => void,
    private readonly getRoutes: GetRoute[] = []
  ) {}

  /** (Re)démarre ou arrête le serveur pour coller aux réglages. */
  async apply(settings: IntegrationSettings): Promise<void> {
    const same =
      this.applied &&
      this.applied.localServer === settings.localServer &&
      this.applied.port === settings.port &&
      this.applied.token === settings.token
    if (same && (this.server || !settings.localServer)) return
    await this.stop()
    this.applied = { ...settings }
    this.error = null
    if (!settings.localServer || !settings.token) return
    const server = new LocalServer({
      port: settings.port,
      token: settings.token,
      onEvent: this.onEvent,
      getRoutes: this.getRoutes
    })
    try {
      await server.start()
      this.server = server
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err)
    }
  }

  get running(): boolean {
    return this.server !== null
  }

  async stop(): Promise<void> {
    const server = this.server
    this.server = null
    await server?.stop()
  }
}
