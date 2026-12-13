/// <reference types="electron-vite/node" />

// Variables fixées au build depuis .env (voir .env.example) — seulement visibles du process main.
interface ImportMetaEnv {
  /** Adresse du projet Supabase du classement entre amis (vide : fonction désactivée). */
  readonly MAIN_VITE_SUPABASE_URL?: string
  /** Clé publique ("publishable" / "anon") de ce projet : publique par conception, protégée par RLS. */
  readonly MAIN_VITE_SUPABASE_KEY?: string
}
