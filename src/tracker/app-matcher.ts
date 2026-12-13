// "Ce processus au premier plan est-il une app de code ?" Module PUR.
//
// On identifie les apps par le NOM DE L'EXÉCUTABLE (Code.exe, rider64.exe…), jamais par le titre
// de la fenêtre : le titre contient tes noms de fichiers/projets, on n'en a pas besoin.
// Les motifs acceptent `*` : l'exécutable de Godot change à chaque version
// (Godot_v4.3-stable_win64.exe), d'où le motif "godot*".

import type { CodeApp } from '@shared/activity'

export type { CodeApp }

export const DEFAULT_CODE_APPS: readonly CodeApp[] = [
  { id: 'vscode', name: 'VS Code', processes: ['code.exe', 'code - insiders.exe'], enabled: true },
  { id: 'cursor', name: 'Cursor', processes: ['cursor.exe'], enabled: true },
  { id: 'visualstudio', name: 'Visual Studio', processes: ['devenv.exe'], enabled: true },
  { id: 'rider', name: 'Rider', processes: ['rider64.exe', 'rider.exe'], enabled: true },
  { id: 'godot', name: 'Godot', processes: ['godot*.exe'], enabled: true },
  { id: 'gamemaker', name: 'GameMaker', processes: ['gamemaker*.exe'], enabled: true },
  { id: 'unity', name: 'Unity', processes: ['unity.exe'], enabled: true },
  { id: 'terminal', name: 'Windows Terminal', processes: ['windowsterminal.exe'], enabled: true },
  { id: 'powershell', name: 'PowerShell', processes: ['pwsh.exe', 'powershell.exe'], enabled: true },
  { id: 'cmd', name: 'Command Prompt', processes: ['cmd.exe'], enabled: true }
]

const escapeRegex = (s: string): string => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')

function compile(pattern: string): RegExp {
  return new RegExp(`^${pattern.trim().split('*').map(escapeRegex).join('.*')}$`, 'i')
}

/** Nom de l'exécutable sans le dossier : "C:\…\Code.exe" → "Code.exe". */
export function exeName(processPath: string): string {
  return processPath.replace(/\\/g, '/').split('/').pop() ?? processPath
}

export class AppMatcher {
  private readonly rules: Array<{ app: CodeApp; regexes: RegExp[] }>

  constructor(apps: readonly CodeApp[]) {
    // Compilé une fois : match() est appelé chaque seconde.
    this.rules = apps.filter((a) => a.enabled).map((app) => ({ app, regexes: app.processes.map(compile) }))
  }

  /** App de code correspondant à ce processus (chemin complet ou nom), ou null. */
  match(processPathOrName: string | null | undefined): CodeApp | null {
    if (!processPathOrName) return null
    const name = exeName(processPathOrName)
    for (const { app, regexes } of this.rules) {
      if (regexes.some((r) => r.test(name))) return app
    }
    return null
  }
}
