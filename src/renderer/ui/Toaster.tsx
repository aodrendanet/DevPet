// Pile de notifications en bas à droite des fenêtres app (voir toast() dans celebrate.ts).
import { useToasts } from './celebrate'

export function Toaster(): React.JSX.Element {
  const toasts = useToasts()
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast-card ${t.kind ?? 'info'}`}>
          <span className="toast-icon" aria-hidden>
            {t.icon}
          </span>
          <div>
            <div className="toast-title">{t.title}</div>
            {t.body && <div className="toast-body">{t.body}</div>}
          </div>
        </div>
      ))}
    </div>
  )
}
