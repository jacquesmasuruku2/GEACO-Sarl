import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/useI18n'
import { supabase } from '../lib/supabase'

export function GeacoChatbot() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const messagesRef = useRef(null)

  useEffect(() => {
    messagesRef.current?.scrollTo({ top: messagesRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open])

  async function submit(event) {
    event.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    const nextMessages = [...messages, { role: 'user', text }].slice(-8)
    setMessages(nextMessages)
    setInput('')
    setError('')
    setBusy(true)

    try {
      if (!supabase) throw new Error('Assistant is unavailable.')
      const { data, error: invokeError } = await supabase.functions.invoke('geaco-chatbot', {
        body: { messages: nextMessages },
      })
      if (invokeError || typeof data?.answer !== 'string') throw invokeError || new Error('No answer.')
      setMessages((current) => [...current, { role: 'model', text: data.answer }].slice(-10))
    } catch {
      setError(t('chatbot.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`geaco-chatbot${open ? ' is-open' : ''}`}>
      {open ? (
        <section className="chatbot__panel" role="dialog" aria-modal="false" aria-labelledby="geaco-chat-title">
          <header className="chatbot__header">
            <div>
              <p>GEACO SARL</p>
              <h2 id="geaco-chat-title">{t('chatbot.title')}</h2>
            </div>
            <button type="button" className="chatbot__close" onClick={() => setOpen(false)} aria-label={t('chatbot.close')}>
              ×
            </button>
          </header>
          <div className="chatbot__messages" ref={messagesRef} aria-live="polite">
            {!messages.length ? <p className="chatbot__message chatbot__message--assistant">{t('chatbot.greeting')}</p> : null}
            {messages.map((message, index) => (
              <p
                className={`chatbot__message chatbot__message--${message.role === 'user' ? 'user' : 'assistant'}`}
                key={`${message.role}-${index}`}
              >
                {message.text}
              </p>
            ))}
            {busy ? <p className="chatbot__typing" role="status">{t('forms.formSending')}</p> : null}
          </div>
          {error ? <p className="chatbot__error" role="alert">{error}</p> : null}
          <form className="chatbot__form" onSubmit={submit}>
            <label className="visually-hidden" htmlFor="geaco-chat-input">{t('chatbot.placeholder')}</label>
            <textarea
              id="geaco-chat-input"
              rows={2}
              maxLength={1600}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t('chatbot.placeholder')}
              required
            />
            <button type="submit" className="btn btn--primary" disabled={busy || !input.trim()}>
              {t('chatbot.send')}
            </button>
          </form>
        </section>
      ) : null}
      <button
        type="button"
        className="chatbot__toggle"
        aria-expanded={open}
        aria-label={t(open ? 'chatbot.close' : 'chatbot.open')}
        onClick={() => setOpen((current) => !current)}
      >
        <span aria-hidden="true">{open ? '×' : '✦'}</span>
        {!open ? <span>{t('chatbot.title')}</span> : null}
      </button>
    </div>
  )
}
