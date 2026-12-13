// Quelle app est au premier plan ? (process main uniquement)
//
// Windows : appels directs à l'API Win32 via koffi (FFI). koffi 2.x embarque ses binaires dans le
// paquet npm : ni compilation, ni téléchargement à l'installation. On ne lit QUE le chemin de
// l'exécutable, jamais le titre de la fenêtre (qui contient tes noms de fichiers/projets).
//
// Derrière l'interface `ForegroundSource` : sur macOS/Linux, on pourra brancher une autre
// implémentation (get-windows, par exemple) sans toucher au tracker.
import koffi from 'koffi'

export interface ForegroundSource {
  /** Chemin complet de l'exécutable au premier plan, ou null (aucun, ou inaccessible). */
  currentProcessPath(): string | null
}

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
/** Durée de validité du cache PID → chemin (un PID peut être réutilisé par un autre processus). */
const CACHE_MS = 10_000

export function createForegroundSource(): ForegroundSource {
  if (process.platform !== 'win32') {
    // Pas encore d'implémentation : le tracker affichera "aucune app de code" et une erreur claire.
    throw new Error(`Détection de l'app au premier plan non disponible sur ${process.platform} pour l'instant`)
  }

  const user32 = koffi.load('user32.dll')
  const kernel32 = koffi.load('kernel32.dll')
  const GetForegroundWindow = user32.func('void* __stdcall GetForegroundWindow()')
  const GetWindowThreadProcessId = user32.func('uint32 __stdcall GetWindowThreadProcessId(void* hWnd, _Out_ uint32* pid)')
  const OpenProcess = kernel32.func('void* __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)')
  const QueryFullProcessImageNameW = kernel32.func(
    'bool __stdcall QueryFullProcessImageNameW(void* hProcess, uint32 flags, _Out_ uint16* exeName, _Inout_ uint32* size)'
  )
  const CloseHandle = kernel32.func('bool __stdcall CloseHandle(void* h)')

  // Tampons réutilisés : aucune allocation à chaque seconde.
  const pidOut = [0]
  const nameBuf = new Uint16Array(1024)
  const sizeInOut = [0]
  const decoder = new TextDecoder('utf-16le')

  let cachedPid = -1
  let cachedPath: string | null = null
  let cachedAt = 0

  return {
    currentProcessPath(): string | null {
      const hwnd = GetForegroundWindow()
      if (!hwnd) return null
      GetWindowThreadProcessId(hwnd, pidOut)
      const pid = pidOut[0]
      const now = Date.now()
      if (pid === cachedPid && now - cachedAt < CACHE_MS) return cachedPath

      let path: string | null = null
      const handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
      if (handle) {
        sizeInOut[0] = nameBuf.length
        if (QueryFullProcessImageNameW(handle, 0, nameBuf, sizeInOut)) {
          path = decoder.decode(nameBuf.subarray(0, sizeInOut[0]))
        }
        CloseHandle(handle)
      }
      // Processus protégé/élevé inaccessible → null : traité comme "pas une app de code".
      cachedPid = pid
      cachedPath = path
      cachedAt = now
      return path
    }
  }
}
