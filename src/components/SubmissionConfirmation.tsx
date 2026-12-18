import type { ReactNode } from 'react'

interface SubmissionConfirmationProps {
  children: ReactNode
  onClose: () => void
  title?: string
}

export function SubmissionConfirmation({
  children,
  onClose,
  title = 'Mensaje enviado.',
}: SubmissionConfirmationProps) {
  return (
    <div className="contact-email__success" role="status">
      <span aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="m5.5 12.5 4 4 9-10" />
        </svg>
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      <button type="button" onClick={onClose}>Cerrar</button>
    </div>
  )
}
