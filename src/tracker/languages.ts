// Fichiers de projet : quel langage (d'après l'extension) et quels chemins ignorer.
// Module PUR.
//
// Seuls les fichiers dont le langage est connu comptent comme "sauvegarde de code" et pour les
// lignes modifiées : un package-lock.json de 10 000 lignes ou une image réimportée ne rapportent rien.

const LANGUAGES: Record<string, string> = {
  gml: 'GML',
  cs: 'C#',
  gd: 'GDScript',
  gdshader: 'Shaders',
  shader: 'Shaders',
  hlsl: 'Shaders',
  glsl: 'Shaders',
  ts: 'TypeScript',
  tsx: 'TypeScript',
  mts: 'TypeScript',
  cts: 'TypeScript',
  js: 'JavaScript',
  jsx: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  py: 'Python',
  lua: 'Lua',
  c: 'C',
  h: 'C/C++',
  cpp: 'C++',
  cc: 'C++',
  cxx: 'C++',
  hpp: 'C++',
  rs: 'Rust',
  go: 'Go',
  java: 'Java',
  kt: 'Kotlin',
  swift: 'Swift',
  html: 'HTML',
  css: 'CSS',
  scss: 'CSS',
  sql: 'SQL',
  sh: 'Shell',
  ps1: 'PowerShell',
  vue: 'Vue',
  svelte: 'Svelte'
}

/** Langage d'un fichier d'après son extension, ou null si ce n'est pas du code reconnu. */
export function languageOf(filePath: string): string | null {
  const base = filePath.replace(/\\/g, '/').split('/').pop() ?? ''
  const dot = base.lastIndexOf('.')
  if (dot <= 0) return null // pas d'extension, ou fichier caché type ".env"
  return LANGUAGES[base.slice(dot + 1).toLowerCase()] ?? null
}

/**
 * Dossiers jamais surveillés : dépendances, caches et sorties de build des moteurs/outils.
 * Sur un projet Unity, `Library/` contient des dizaines de milliers de fichiers réécrits par
 * l'éditeur : le surveiller coûterait cher et compterait des "sauvegardes" que tu n'as pas faites.
 */
export const IGNORED_DIRS: ReadonlySet<string> = new Set([
  // général
  '.git',
  'node_modules',
  'dist',
  'out',
  'build',
  'builds',
  '.cache',
  '.vs',
  '.idea',
  '.vscode',
  'coverage',
  // C# / .NET
  'bin',
  'obj',
  // Godot
  '.godot',
  '.import'
])

/**
 * Dossiers d'Unity, ignorés seulement avec leur casse EXACTE : un `src/library/` à toi reste
 * suivi, le `Library/` d'Unity non.
 */
export const IGNORED_DIRS_EXACT_CASE: ReadonlySet<string> = new Set(['Library', 'Temp', 'Logs', 'UserSettings'])

/** Le chemin (relatif à un dossier suivi) passe-t-il par un dossier ignoré ? */
export function isIgnoredPath(relativePath: string): boolean {
  const parts = relativePath.replace(/\\/g, '/').split('/')
  // On teste les DOSSIERS (pas le nom du fichier lui-même).
  for (let i = 0; i < parts.length - 1; i++) {
    if (IGNORED_DIRS.has(parts[i].toLowerCase()) || IGNORED_DIRS_EXACT_CASE.has(parts[i])) return true
  }
  return false
}
