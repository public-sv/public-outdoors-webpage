import type { Ref } from 'react'

export const emailContacts = [
  { id: 'iris', name: 'Iris Quinteros' },
  { id: 'zayda', name: 'Zayda Reyes' },
] as const

export type EmailContactId = (typeof emailContacts)[number]['id']

interface EmailContactChooserProps {
  onClose: () => void
  onSelect: (contact: (typeof emailContacts)[number]) => void
  panelRef?: Ref<HTMLDivElement>
  purpose?: 'availability' | 'quote'
  sendingContact: EmailContactId | null
  titleId: string
  viewportSheet?: boolean
  zaydaFirst: boolean
}

export function EmailContactChooser({
  onClose,
  onSelect,
  panelRef,
  purpose = 'quote',
  sendingContact,
  titleId,
  viewportSheet = false,
  zaydaFirst,
}: EmailContactChooserProps) {
  const [iris, zayda] = emailContacts
  const orderedContacts = zaydaFirst ? [zayda, iris] : [iris, zayda]
  const isAvailabilityInquiry = purpose === 'availability'
  const actionLabel = isAvailabilityInquiry ? 'Enviar consulta' : 'Enviar cotización'

  return (
    <div
      className={`contact-card__whatsapp-panel${viewportSheet ? ' is-viewport-sheet' : ''}`}
      ref={panelRef}
      data-export-exclude="true"
      onClick={sendingContact ? undefined : onClose}
    >
      <div
        className="contact-card__whatsapp-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="contact-card__whatsapp-header">
          <div>
            <span>Correo</span>
            <strong id={titleId}>
              ¿A quién deseas enviar {isAvailabilityInquiry ? 'la consulta' : 'la cotización'}?
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar contactos de correo"
            disabled={Boolean(sendingContact)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="contact-card__whatsapp-list">
          {orderedContacts.map((contact) => (
            <button
              type="button"
              onClick={() => onSelect(contact)}
              disabled={Boolean(sendingContact)}
              key={contact.id}
              aria-label={`${actionLabel} a ${contact.name}`}
            >
              <span className="contact-card__whatsapp-avatar" aria-hidden="true">
                {contact.name.charAt(0)}
              </span>
              <span>
                <strong>{contact.name}</strong>
                <small>
                  {sendingContact === contact.id ? 'Enviando…' : actionLabel}
                </small>
              </span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 12h8M13 8l4 4-4 4" />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
