import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { createPortal } from 'react-dom'
import {
  EmailContactChooser,
  type EmailContactId,
} from './EmailContactChooser'
import { SubmissionConfirmation } from './SubmissionConfirmation'
import { getRandomZaydaFirst } from './WhatsAppContactChooser'

type SendState = 'idle' | 'sending' | 'sent' | 'error'
type ContactField = 'name' | 'email' | 'subject' | 'message'

interface ContactEmailComposerProps {
  availabilitySpace?: AvailabilityInquirySpace
  initialMessage?: string
  initialSubject?: string
  onClose: () => void
}

export interface AvailabilityInquirySpace {
  description: string
  imageAlt: string
  imageUrl: string
  locationId: string
  locationName: string
  name: string
  spaceId: string
}

const recipient = 'marketing@publicsv.net'

function newSubmissionId() {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function ContactEmailComposer({
  availabilitySpace,
  initialMessage = '',
  initialSubject = 'Consulta desde el sitio web',
  onClose,
}: ContactEmailComposerProps) {
  const dialog = useRef<HTMLDivElement>(null)
  const emailPanel = useRef<HTMLDivElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const emailInput = useRef<HTMLInputElement>(null)
  const subjectInput = useRef<HTMLInputElement>(null)
  const messageInput = useRef<HTMLTextAreaElement>(null)
  const abortController = useRef<AbortController | null>(null)
  const submissionId = useRef(newSubmissionId())
  const sendStateRef = useRef<SendState>('idle')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [subject, setSubject] = useState(initialSubject)
  const [message, setMessage] = useState(initialMessage)
  const [sendState, setSendState] = useState<SendState>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [invalidField, setInvalidField] = useState<ContactField | null>(null)
  const [contactChooserOpen, setContactChooserOpen] = useState(false)
  const [sendingContact, setSendingContact] = useState<EmailContactId | null>(null)
  const [zaydaFirst, setZaydaFirst] = useState(false)
  const messageMaximum = availabilitySpace ? 4_000 : 5_000

  useEffect(() => {
    sendStateRef.current = sendState
  }, [sendState])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previouslyFocused = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    nameInput.current?.focus({ preventScroll: true })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && sendStateRef.current !== 'sending') {
        if (contactChooserOpen) {
          setContactChooserOpen(false)
          return
        }
        onClose()
        return
      }
      if (event.key !== 'Tab' || !dialog.current) return

      const focusable = Array.from(
        dialog.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled)',
        ),
      )
      const first = focusable[0]
      const last = focusable.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      abortController.current?.abort()
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus({ preventScroll: true })
    }
  }, [contactChooserOpen, onClose])

  useEffect(() => {
    if (!contactChooserOpen) return
    emailPanel.current?.querySelector<HTMLButtonElement>('.contact-card__whatsapp-list button')
      ?.focus({ preventScroll: true })
  }, [contactChooserOpen])

  const clearValidationError = (field: ContactField) => {
    if (invalidField !== field) return
    setInvalidField(null)
    setErrorMessage('')
    sendStateRef.current = 'idle'
    setSendState('idle')
  }

  const showValidationError = (
    field: ContactField,
    message: string,
    fieldRef: { current: HTMLInputElement | HTMLTextAreaElement | null },
  ) => {
    setInvalidField(field)
    setErrorMessage(message)
    sendStateRef.current = 'error'
    setSendState('error')
    requestAnimationFrame(() => fieldRef.current?.focus())
  }

  const validateForm = () => {
    if (!name.trim()) {
      showValidationError('name', 'Ingresa tu nombre.', nameInput)
      return false
    }
    if (!email.trim()) {
      showValidationError('email', 'Ingresa tu correo electrónico.', emailInput)
      return false
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showValidationError('email', 'Ingresa un correo electrónico válido.', emailInput)
      return false
    }
    if (!availabilitySpace && !subject.trim()) {
      showValidationError('subject', 'Ingresa el asunto del mensaje.', subjectInput)
      return false
    }
    if (!message.trim()) {
      showValidationError(
        'message',
        availabilitySpace ? 'Describe tu consulta.' : 'Escribe tu mensaje.',
        messageInput,
      )
      return false
    }
    return true
  }

  const deliverEmail = async (salesContact?: EmailContactId) => {
    if (sendState === 'sending') return

    sendStateRef.current = 'sending'
    setSendState('sending')
    setSendingContact(salesContact ?? null)
    setErrorMessage('')
    setInvalidField(null)
    abortController.current = new AbortController()

    try {
      const submittedMessage = availabilitySpace
        ? [
            'Consulta de disponibilidad',
            `Espacio: ${availabilitySpace.name}`,
            `Ubicación: ${availabilitySpace.locationName}`,
            `Identificador: ${availabilitySpace.locationId} / ${availabilitySpace.spaceId}`,
            '',
            'Consulta del cliente:',
            message,
          ].join('\n')
        : message
      const response = await fetch('/api/contact/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          message: submittedMessage,
          name,
          ...(salesContact ? { salesContact } : {}),
          subject,
          submissionId: submissionId.current,
        }),
        signal: abortController.current.signal,
      })
      const payload = await response.json().catch(() => null) as
        | { error?: string }
        | null

      if (!response.ok) {
        throw new Error(payload?.error || 'No fue posible enviar el mensaje.')
      }

      sendStateRef.current = 'sent'
      setSendState('sent')
      setContactChooserOpen(false)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'No fue posible enviar el mensaje.',
      )
      sendStateRef.current = 'error'
      setSendState('error')
    } finally {
      abortController.current = null
      setSendingContact(null)
    }
  }

  const sendEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (sendState === 'sending' || !validateForm()) return
    if (availabilitySpace) {
      setZaydaFirst(getRandomZaydaFirst())
      setContactChooserOpen(true)
      return
    }
    void deliverEmail()
  }

  const selectContact = (contact: { id: EmailContactId }) => {
    void deliverEmail(contact.id)
  }

  return createPortal(
    <div
      className="contact-email"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && sendState !== 'sending') onClose()
      }}
    >
      <div
        className={`contact-email__dialog${availabilitySpace ? ' contact-email__dialog--availability' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-email-title"
        ref={dialog}
      >
        <header className="contact-email__header">
          <h2 id="contact-email-title">
            {availabilitySpace ? 'Consulta este espacio.' : 'Hablemos de tu idea.'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={sendState === 'sending'}
            aria-label="Cerrar correo"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </header>

        {sendState === 'sent' ? (
          <SubmissionConfirmation onClose={onClose}>
            {availabilitySpace
              ? <>Recibimos tu consulta sobre <strong>{availabilitySpace.name}</strong>. Nuestro equipo se pondrá en contacto contigo.</>
              : <>Tu correo llegó a <strong>{recipient}</strong>. Nuestro equipo se pondrá en contacto contigo.</>}
          </SubmissionConfirmation>
        ) : (
          <form className="contact-email__form" onSubmit={sendEmail} noValidate>
            {availabilitySpace && (
              <article className="contact-email__space">
                <img src={availabilitySpace.imageUrl} alt={availabilitySpace.imageAlt} />
                <div>
                  <strong>{availabilitySpace.name}</strong>
                  <span>{availabilitySpace.locationName}</span>
                  <p>{availabilitySpace.description}</p>
                </div>
              </article>
            )}

            <div className="contact-email__identity">
              <label>
                <span>Tu nombre</span>
                <input
                  ref={nameInput}
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    clearValidationError('name')
                  }}
                  maxLength={120}
                  aria-invalid={invalidField === 'name'}
                  aria-describedby={invalidField === 'name' ? 'contact-email-error' : undefined}
                />
              </label>
              <label>
                <span>Tu correo</span>
                <input
                  ref={emailInput}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    clearValidationError('email')
                  }}
                  maxLength={254}
                  aria-invalid={invalidField === 'email'}
                  aria-describedby={invalidField === 'email' ? 'contact-email-error' : undefined}
                />
              </label>
            </div>

            {!availabilitySpace && (
              <label>
                <span>Asunto</span>
                <input
                  ref={subjectInput}
                  type="text"
                  value={subject}
                  onChange={(event) => {
                    setSubject(event.target.value)
                    clearValidationError('subject')
                  }}
                  maxLength={160}
                  aria-invalid={invalidField === 'subject'}
                  aria-describedby={invalidField === 'subject' ? 'contact-email-error' : undefined}
                />
              </label>
            )}

            <label className="contact-email__message">
              <span>{availabilitySpace ? 'Descripción de tu consulta' : 'Tu mensaje'}</span>
              <textarea
                ref={messageInput}
                value={message}
                onChange={(event) => {
                  setMessage(event.target.value)
                  clearValidationError('message')
                }}
                maxLength={messageMaximum}
                rows={7}
                placeholder={availabilitySpace
                  ? 'Cuéntanos sobre tus fechas, campaña o cualquier detalle que debamos considerar.'
                  : undefined}
                aria-invalid={invalidField === 'message'}
                aria-describedby={invalidField === 'message' ? 'contact-email-error' : undefined}
              />
              <small>
                {message.length.toLocaleString('es-SV')} / {messageMaximum.toLocaleString('es-SV')}
              </small>
            </label>

            {errorMessage && (
              <p id="contact-email-error" className="contact-email__error" role="alert">
                {errorMessage}
              </p>
            )}

            <footer className="contact-email__footer">
              <p>
                {availabilitySpace
                  ? 'Confirmaremos disponibilidad directamente a tu correo.'
                  : 'Responderemos directamente a tu correo.'}
              </p>
              <button type="submit" disabled={sendState === 'sending'}>
                <span>{sendState === 'sending' ? 'Enviando' : 'Enviar mensaje'}</span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m4 12 15-7-4.5 14-3-5-7.5-2Z" />
                  <path d="m11.5 14 3.5-4" />
                </svg>
              </button>
            </footer>
          </form>
        )}
      </div>
      {availabilitySpace && contactChooserOpen && (
        <EmailContactChooser
          onClose={() => setContactChooserOpen(false)}
          onSelect={selectContact}
          panelRef={emailPanel}
          purpose="availability"
          sendingContact={sendingContact}
          titleId="availability-inquiry-email-title"
          viewportSheet
          zaydaFirst={zaydaFirst}
        />
      )}
    </div>,
    document.body,
  )
}
