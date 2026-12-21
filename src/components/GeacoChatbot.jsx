import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/useI18n'
import { supabase } from '../lib/supabase'

const WELCOME_SESSION_KEY = 'geaco-chatbot-welcome-shown'
const SOUND_SETTING_KEY = 'geaco-chatbot-sound-enabled'
const VISITOR_NAME_KEY = 'geaco-chatbot-visitor-name'
let welcomeClaimedThisPage = false

function readStoredValue(key, fallback = '') {
  try {
    return window.localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function markWelcomeShown() {
  welcomeClaimedThisPage = true
  try {
    window.sessionStorage.setItem(WELCOME_SESSION_KEY, '1')
  } catch {
    // The greeting remains available for the current page view.
  }
}

function hasWelcomeBeenShown() {
  if (welcomeClaimedThisPage) return true
  try {
    return Boolean(window.sessionStorage.getItem(WELCOME_SESSION_KEY))
  } catch {
    return false
  }
}

function playWelcomeSound(audioContext) {
  if (!audioContext || audioContext.state !== 'running') return

  const now = audioContext.currentTime
  const oscillator = audioContext.createOscillator()
  const filter = audioContext.createBiquadFilter()
  const volume = audioContext.createGain()

  oscillator.type = 'sawtooth'
  oscillator.frequency.setValueAtTime(170, now)
  oscillator.frequency.exponentialRampToValueAtTime(82, now + 0.14)
  oscillator.frequency.setValueAtTime(150, now + 0.22)
  oscillator.frequency.exponentialRampToValueAtTime(76, now + 0.4)
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(620, now)
  volume.gain.setValueAtTime(0.0001, now)
  volume.gain.linearRampToValueAtTime(0.045, now + 0.025)
  volume.gain.linearRampToValueAtTime(0.0001, now + 0.15)
  volume.gain.setValueAtTime(0.0001, now + 0.22)
  volume.gain.linearRampToValueAtTime(0.045, now + 0.245)
  volume.gain.linearRampToValueAtTime(0.0001, now + 0.43)

  oscillator.connect(filter)
  filter.connect(volume)
  volume.connect(audioContext.destination)
  oscillator.start(now)
  oscillator.stop(now + 0.45)
}

function renderMessageWithLinks(text) {
  const urlPattern = /https:\/\/(?:www\.)?geacosarl\.org(?:\/[^\s<>"']*)?/g
  const parts = []
  let cursor = 0

  for (const match of text.matchAll(urlPattern)) {
    let url = match[0]
    let punctuation = ''
    while (/[.,;:!?)]$/.test(url)) {
      punctuation = url.slice(-1) + punctuation
      url = url.slice(0, -1)
    }

    if (match.index > cursor) parts.push(text.slice(cursor, match.index))
    parts.push(
      <a href={url} key={`${url}-${match.index}`} rel="noopener noreferrer" target="_blank">
        {url}
      </a>,
      punctuation,
    )
    cursor = match.index + match[0].length
  }

  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}

export function GeacoChatbot({ standalone = false }) {
  const { t, locale } = useI18n()
  const [open, setOpen] = useState(standalone)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [nameEditorOpen, setNameEditorOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState(() => readStoredValue(VISITOR_NAME_KEY))
  const [visitorName, setVisitorName] = useState(() => readStoredValue(VISITOR_NAME_KEY))
  const [soundEnabled, setSoundEnabled] = useState(
    () => readStoredValue(SOUND_SETTING_KEY, 'true') === 'true',
  )
  const [menuNotice, setMenuNotice] = useState('')
  const assistantPath = `/${locale}/assistant-chat`
  const messagesRef = useRef(null)
  const visitorOpenedRef = useRef(false)
  const audioContextRef = useRef(null)
  const soundEnabledRef = useRef(soundEnabled)

  useEffect(() => {
    messagesRef.current?.scrollTo({ top: messagesRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open])

  useEffect(() => {
    function unlockAudio() {
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext
      if (!AudioContextConstructor) return
      try {
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          audioContextRef.current = new AudioContextConstructor()
        }
        if (audioContextRef.current.state === 'suspended') {
          audioContextRef.current.resume().catch((audioError) => {
            console.warn('Could not enable the chatbot notification sound.', audioError)
          })
        }
      } catch (audioError) {
        console.warn('Could not enable the chatbot notification sound.', audioError)
      }
    }

    window.addEventListener('pointerdown', unlockAudio, { once: true })
    window.addEventListener('keydown', unlockAudio, { once: true })

    let timerId
    if (!standalone && !hasWelcomeBeenShown()) {
      timerId = window.setTimeout(() => {
        if (visitorOpenedRef.current || hasWelcomeBeenShown()) return
        markWelcomeShown()
        setOpen(true)
        if (soundEnabledRef.current && audioContextRef.current?.state === 'running') {
          playWelcomeSound(audioContextRef.current)
        }
      }, 5000 + Math.random() * 5000)
    }

    return () => {
      window.clearTimeout(timerId)
      window.removeEventListener('pointerdown', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch((audioError) => {
          console.warn('Could not close the chatbot notification audio context.', audioError)
        })
      }
    }
  }, [standalone])

  useEffect(() => {
    soundEnabledRef.current = soundEnabled
  }, [soundEnabled])

  async function sendQuestion(question) {
    const text = question.trim()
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
      if (soundEnabledRef.current && audioContextRef.current?.state === 'running') {
        playWelcomeSound(audioContextRef.current)
      }
    } catch {
      setError(t('chatbot.error'))
    } finally {
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    sendQuestion(input)
  }

  function closeChat() {
    setOpen(false)
    setMenuOpen(false)
    markWelcomeShown()
  }

  function saveVisitorName(event) {
    event.preventDefault()
    const nextName = nameDraft.trim().slice(0, 60)
    setVisitorName(nextName)
    setNameDraft(nextName)
    setNameEditorOpen(false)
    setMenuNotice('')
    try {
      if (nextName) window.localStorage.setItem(VISITOR_NAME_KEY, nextName)
      else window.localStorage.removeItem(VISITOR_NAME_KEY)
    } catch {
      setMenuNotice(t('chatbot.nameSavedForSession'))
    }
  }

  function toggleSound() {
    const nextEnabled = !soundEnabled
    setSoundEnabled(nextEnabled)
    setMenuNotice('')
    try {
      window.localStorage.setItem(SOUND_SETTING_KEY, String(nextEnabled))
    } catch {
      setMenuNotice(t('chatbot.soundSessionOnly'))
    }
  }

  function downloadTranscript() {
    const transcript = [
      'GEACO SARL — Assistant GEACO',
      visitorName ? `${t('chatbot.visitor')}: ${visitorName}` : '',
      '',
      t('chatbot.greeting'),
      ...messages.map((message) => {
        const speaker = message.role === 'user'
          ? visitorName || t('chatbot.visitor')
          : t('chatbot.title')
        return `${speaker}: ${message.text}`
      }),
    ].filter(Boolean).join('\n\n')
    const blob = new Blob([transcript], { type: 'text/plain;charset=utf-8' })
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = 'conversation-geaco.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    setMenuNotice(t('chatbot.transcriptDownloaded'))
    setMenuOpen(false)
  }

  function openPopout() {
    markWelcomeShown()
    const popup = window.open(
      `${window.location.origin}${assistantPath}`,
      'geaco-assistant-chat',
      'popup,width=440,height=760,resizable=yes',
    )
    if (!popup) {
      setMenuNotice(t('chatbot.popupBlocked'))
      return
    }
    setMenuOpen(false)
  }

  async function copyChatLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${assistantPath}`)
      setMenuNotice(t('chatbot.linkCopied'))
    } catch {
      setMenuNotice(t('chatbot.clipboardUnavailable'))
    }
    setMenuOpen(false)
  }

  return (
    <div className={`geaco-chatbot${open ? ' is-open' : ''}${standalone ? ' geaco-chatbot--standalone' : ''}`}>
      {open ? (
        <section className="chatbot__panel" role="dialog" aria-modal="false" aria-labelledby="geaco-chat-title">
          <header className="chatbot__header">
            <div>
              <p>GEACO SARL</p>
              <h2 id="geaco-chat-title">{t('chatbot.title')}</h2>
            </div>
            <div className="chatbot__header-actions">
              <button
                type="button"
                className="chatbot__menu-trigger"
                aria-label={t('chatbot.settings')}
                aria-expanded={menuOpen}
                aria-controls="geaco-chat-settings"
                onClick={() => {
                  setMenuNotice('')
                  setMenuOpen((current) => !current)
                }}
              >
                <span aria-hidden="true">☰</span>
              </button>
              {!standalone ? (
                <button type="button" className="chatbot__close" onClick={closeChat} aria-label={t('chatbot.close')}>
                  ×
                </button>
              ) : null}
            </div>
            {menuOpen ? (
              <div className="chatbot__settings" id="geaco-chat-settings" aria-label={t('chatbot.settings')}>
                <button type="button" onClick={() => setNameEditorOpen((current) => !current)}>
                  <span aria-hidden="true">✎</span>
                  {t('chatbot.changeName')}
                </button>
                {nameEditorOpen ? (
                  <form className="chatbot__name-form" onSubmit={saveVisitorName}>
                    <label className="visually-hidden" htmlFor="geaco-chat-name">{t('chatbot.nameLabel')}</label>
                    <input
                      id="geaco-chat-name"
                      value={nameDraft}
                      maxLength={60}
                      onChange={(event) => setNameDraft(event.target.value)}
                      placeholder={t('chatbot.namePlaceholder')}
                    />
                    <button type="submit">{t('chatbot.saveName')}</button>
                  </form>
                ) : null}
                <button type="button" onClick={downloadTranscript} disabled={!messages.length}>
                  <span aria-hidden="true">↓</span>
                  {t('chatbot.downloadTranscript')}
                </button>
                <button type="button" onClick={toggleSound} aria-pressed={soundEnabled}>
                  <span aria-hidden="true">{soundEnabled ? '♫' : '♪'}</span>
                  {soundEnabled ? t('chatbot.soundOn') : t('chatbot.soundOff')}
                </button>
                <button type="button" onClick={openPopout}>
                  <span aria-hidden="true">↗</span>
                  {t('chatbot.popout')}
                </button>
                <button type="button" onClick={copyChatLink}>
                  <span aria-hidden="true">⌁</span>
                  {t('chatbot.copyChatLink')}
                </button>
              </div>
            ) : null}
          </header>
          <div className="chatbot__messages" ref={messagesRef} aria-live="polite">
            {!messages.length ? <p className="chatbot__message chatbot__message--assistant">{t('chatbot.greeting')}</p> : null}
            {!messages.length ? (
              <div className="chatbot__suggestions" aria-label={t('chatbot.suggestionsLabel')}>
                {t('chatbot.suggestions').map((suggestion) => (
                  <button
                    type="button"
                    key={suggestion}
                    onClick={() => sendQuestion(suggestion)}
                    disabled={busy}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : null}
            {messages.map((message, index) => (
              <p
                className={`chatbot__message chatbot__message--${message.role === 'user' ? 'user' : 'assistant'}`}
                key={`${message.role}-${index}`}
              >
                {message.role === 'user' ? (
                  <>
                    {visitorName ? <span className="chatbot__message-name">{visitorName}</span> : null}
                    {message.text}
                  </>
                ) : renderMessageWithLinks(message.text)}
              </p>
            ))}
            {busy ? <p className="chatbot__typing" role="status">{t('forms.formSending')}</p> : null}
          </div>
          {error ? <p className="chatbot__error" role="alert">{error}</p> : null}
          {menuNotice ? <p className="chatbot__notice" role="status">{menuNotice}</p> : null}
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
      {!standalone ? (
        <button
          type="button"
          className="chatbot__toggle"
          aria-expanded={open}
          aria-label={t(open ? 'chatbot.close' : 'chatbot.open')}
          onClick={() => {
            visitorOpenedRef.current = true
            markWelcomeShown()
            setOpen((current) => !current)
          }}
        >
          <span aria-hidden="true">{open ? '×' : '✦'}</span>
          {!open ? <span>{t('chatbot.title')}</span> : null}
        </button>
      ) : null}
    </div>
  )
}
