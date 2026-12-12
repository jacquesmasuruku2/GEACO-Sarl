import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '../i18n/useI18n'
import { supabase } from '../lib/supabase'

function messageTime(value, locale) {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function MemberSupportChat({ user }) {
  const { t, locale } = useI18n()
  const [conversation, setConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const loadConversation = useCallback(async () => {
    if (!supabase || !user?.id) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    try {
      const { data: existing, error: findError } = await supabase
        .from('site_support_conversations')
        .select('id,status')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (findError) throw findError

      if (existing) {
        setConversation(existing)
        const { data, error: messagesError } = await supabase
          .from('site_support_messages')
          .select('id,sender_id,body,created_at')
          .eq('conversation_id', existing.id)
          .order('created_at', { ascending: true })
        if (messagesError) throw messagesError
        setMessages(data ?? [])
      } else {
        setConversation(null)
        setMessages([])
      }
    } catch {
      setError(t('common.contentUnavailable'))
    } finally {
      setLoading(false)
    }
  }, [t, user?.id])

  useEffect(() => {
    loadConversation()
  }, [loadConversation])

  useEffect(() => {
    if (!supabase || !conversation?.id) return undefined
    const channel = supabase
      .channel(`member-support-${conversation.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'site_support_messages',
          filter: `conversation_id=eq.${conversation.id}`,
        },
        (payload) => {
          setMessages((current) =>
            current.some((message) => message.id === payload.new.id) ? current : [...current, payload.new],
          )
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'site_support_conversations',
          filter: `id=eq.${conversation.id}`,
        },
        (payload) => setConversation(payload.new),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [conversation?.id])

  async function startConversation() {
    if (!supabase || !user?.id) return
    setBusy(true)
    setError('')
    try {
      const { data, error: createError } = await supabase
        .from('site_support_conversations')
        .insert({
          user_id: user.id,
          user_email: user.email,
          contact_name: user.user_metadata?.full_name || '',
        })
        .select('id,status')
        .single()
      if (createError) throw createError
      setConversation(data)
      setMessages([])
    } catch {
      setError(t('common.contentUnavailable'))
    } finally {
      setBusy(false)
    }
  }

  async function sendMessage(event) {
    event.preventDefault()
    const cleanBody = body.trim()
    if (!supabase || !user?.id || !conversation?.id || !cleanBody || cleanBody.length > 4000) return
    setBusy(true)
    setError('')
    try {
      const { error: sendError } = await supabase.from('site_support_messages').insert({
        conversation_id: conversation.id,
        sender_id: user.id,
        body: cleanBody,
      })
      if (sendError) throw sendError
      setBody('')
    } catch {
      setError(t('common.contentUnavailable'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="account-panel account-panel--chat" aria-labelledby="account-chat-title">
      <header className="account-panel__head">
        <h2 id="account-chat-title">{t('account.chat')}</h2>
        <p>{t('account.supportLead')}</p>
      </header>
      {loading ? <p className="form-note">{t('account.chat')}…</p> : null}
      {error ? <p className="admin-error" role="alert">{error}</p> : null}
      {!loading && !conversation ? (
        <button type="button" className="btn btn--primary" onClick={startConversation} disabled={busy}>
          {busy ? t('forms.formSending') : t('account.startChat')}
        </button>
      ) : null}
      {!loading && conversation?.status === 'closed' ? (
        <button type="button" className="btn btn--outline" onClick={startConversation} disabled={busy}>
          {t('account.startChat')}
        </button>
      ) : null}
      {!loading && conversation ? (
        <>
          {conversation.status === 'closed' ? <p className="form-note">{t('account.conversationClosed')}</p> : null}
          {conversation.status === 'open' ? (
            <form className="member-chat__form" onSubmit={sendMessage}>
              <label className="visually-hidden" htmlFor="member-chat-message">{t('account.messagePlaceholder')}</label>
              <textarea
                id="member-chat-message"
                value={body}
                maxLength={4000}
                rows={3}
                onChange={(event) => setBody(event.target.value)}
                placeholder={t('account.messagePlaceholder')}
                required
              />
              <button type="submit" className="btn btn--primary" disabled={busy || !body.trim()}>
                {busy ? t('forms.formSending') : t('account.sendMessage')}
              </button>
            </form>
          ) : null}
          <div className="member-chat__messages" aria-live="polite">
            {messages.map((message) => (
              <article
                className={`member-chat__message${message.sender_id === user.id ? ' is-own' : ''}`}
                key={message.id}
              >
                <p>{message.body}</p>
                <time dateTime={message.created_at}>{messageTime(message.created_at, locale)}</time>
              </article>
            ))}
          </div>
        </>
      ) : null}
    </section>
  )
}
