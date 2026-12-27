import {
  useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
} from 'react'

const FIELD = 'min-h-11 w-full min-w-0 rounded-xs border-2 border-muted bg-ink px-3 py-2 text-base text-text placeholder:text-muted disabled:opacity-60'
const LABEL = 'grid min-w-0 gap-1 text-sm font-medium text-muted'

export function Card({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 border border-line border-t-4 border-t-brand bg-panel print:break-inside-avoid">
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 className="text-lg">{title}</h2>
          {action}
        </div>
      )}
      <div className="grid gap-4 p-4 *:min-w-0">{children}</div>
    </section>
  )
}

const VARIANTS = {
  primary: 'bg-brand text-on-brand hover:brightness-110',
  quiet: 'border-2 border-line bg-panel hover:border-brand',
  danger: 'border-2 border-danger text-danger hover:bg-raised',
  plain: 'text-muted underline-offset-4 hover:text-text hover:underline',
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS
}) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xs px-4 py-1.5 font-papan font-bold uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}

export function Input({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className={LABEL}>{label}<input className={FIELD} {...props} /></label>
}

export function Select({ label, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return <label className={LABEL}>{label}<select className={FIELD} {...props}>{children}</select></label>
}

export function Checkbox({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="size-5 accent-brand" {...props} />
      {label}
    </label>
  )
}

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'success'; children?: ReactNode }) {
  if (!children) return null
  const error = tone === 'error'
  return (
    <p role={error ? 'alert' : 'status'} className={`border-l-4 bg-raised/50 px-3 py-2 text-sm ${error ? 'border-danger text-danger' : 'border-good text-good'}`}>
      {children}
    </p>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted">{children}</p>
}

/** Jendela di atas halaman. Fokus dan tombol Esc diurus peramban lewat elemen dialog. */
export function Modal({ title, onClose, className = '', children }: {
  title: string
  onClose: () => void
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && ref.current.close()}
      className={`max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-auto border border-line border-t-4 border-t-brand bg-panel p-0 text-text ${className || 'm-auto'}`}
    >
      {children}
    </dialog>
  )
}

/** Minta kepastian sebelum tindakan yang tidak bisa dibatalkan. */
export function Confirm({ title, action, busy, onConfirm, onClose, children }: {
  title: string
  action: string
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="grid gap-4 p-5">
        <h2 className="text-xl">{title}</h2>
        <div className="text-sm text-muted">{children}</div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>Batal</Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>{action}</Button>
        </div>
      </div>
    </Modal>
  )
}

/** Seperti Confirm, tetapi alasannya wajib ditulis karena akan masuk riwayat. */
export function AskReason({ title, action, busy, error, onConfirm, onClose, children }: {
  title: string
  action: string
  busy: boolean
  error: string
  onConfirm: (reason: string) => void
  onClose: () => void
  children?: ReactNode
}) {
  const [reason, setReason] = useState('')
  return (
    <Modal title={title} onClose={onClose}>
      <form className="grid gap-4 p-5" onSubmit={(event) => { event.preventDefault(); onConfirm(reason) }}>
        <h2 className="text-xl">{title}</h2>
        {children && <div className="text-sm text-muted">{children}</div>}
        <Input label="Alasan (masuk riwayat)" value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={200} required />
        <Notice>{error}</Notice>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={busy}>{action}</Button>
        </div>
      </form>
    </Modal>
  )
}
