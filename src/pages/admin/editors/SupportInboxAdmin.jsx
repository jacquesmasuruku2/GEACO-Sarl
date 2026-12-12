import { useCallback, useEffect, useState } from 'react'
import { useAuthSession } from '../../../hooks/useAuthSession'
import { supabase } from '../../../lib/supabase'

function formatWhen(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export function SupportInboxAdmin() {
  const { user, loading: authLoading } = useAuthSession()
  const [conversations, setConversations] = useState([])
  const [selected, setSelected] = useState(null)
  const [messages, setMessages] = useState([])
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadConversations = useCallback(async () => {
    if (!supabase) return
    try {
      const { data, error: queryError } = await supabase
        .from('site_support_conversations')
        .select('id,user_id,user_email,contact_name,subject,status,created_at,updated_at')
        .order('updated_at', { ascending: false })
      if (queryError) throw queryError
      setConversations(data ?? [])
      setSelected((current) => current ? (data ?? []).find((item) => item.id === current.id) ?? current : current)
      setError('')
    } catch {
      setError('Les conversations ne peuvent pas être chargées pour le moment.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadMessages = useCallback(async (conversationId) => {
    if (!supabase || !conversationId) return
    try {
      const { data, error: queryError } = await supabase
        .from('site_support_messages')
        .select('id,sender_id,body,created_at')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
      if (queryError) throw queryError
      setMessages(data ?? [])
    } catch {
      setError('Les messages ne peuvent pas être chargés pour le moment.')
    }
  }, [])

  useEffect(() => {
    loadConversations()
    if (!supabase) return undefined
    const channel = supabase
      .channel('admin-support-conversations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_support_conversations' }, () => {
        loadConversations()
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [loadConversations])

  useEffect(() => {
    if (!selected?.id || !supabase) {
      setMessages([])
      return undefined
    }
    loadMessages(selected.id)
    const channel = supabase
      .channel(`admin-support-${selected.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'site_support_messages',
          filter: `conversation_id=eq.${selected.id}`,
        },
        (payload) => {
          setMessages((current) =>
            current.some((message) => message.id === payload.new.id) ? current : [...current, payload.new],
          )
        },
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [loadMessages, selected?.id])

  async function sendMessage(event) {
    event.preventDefault()
    const cleanBody = body.trim()
    if (authLoading || !supabase || !user?.id || !selected?.id || selected.status !== 'open' || !cleanBody) return
    setBusy(true)
    setError('')
    try {
      const { error: insertError } = await supabase.from('site_support_messages').insert({
        conversation_id: selected.id,
        sender_id: user.id,
        body: cleanBody,
      })
      if (insertError) throw insertError
      setBody('')
    } catch {
      setError('Le message n’a pas pu être envoyé.')
    } finally {
      setBusy(false)
    }
  }

  async function closeConversation() {
    if (!supabase || !selected) return
    setBusy(true)
    setError('')
    try {
      const { error: updateError } = await supabase
        .from('site_support_conversations')
        .update({ status: 'closed' })
        .eq('id', selected.id)
      if (updateError) throw updateError
      setSelected({ ...selected, status: 'closed' })
    } catch {
      setError('La conversation n’a pas pu être clôturée.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="admin-section support-admin">
      <div className="admin-section__head">
        <h2>Conversations avec les candidats</h2>
        <button type="button" className="btn btn--ghost" onClick={loadConversations} disabled={loading}>
          {loading ? 'Chargement…' : 'Actualiser'}
        </button>
      </div>
      {error ? <p className="admin-error admin-feedback" role="alert">{error}</p> : null}
      <div className="support-admin__layout">
        <div className="support-admin__list">
          {conversations.map((conversation) => (
            <button
              type="button"
              className={selected?.id === conversation.id ? 'is-active' : ''}
              onClick={() => setSelected(conversation)}
              key={conversation.id}
            >
              <strong>{conversation.contact_name || conversation.user_email}</strong>
              <span>{conversation.user_email}</span>
              <small>{conversation.status === 'open' ? 'Ouverte' : 'Clôturée'} · {formatWhen(conversation.updated_at)}</small>
            </button>
          ))}
          {!loading && !conversations.length ? <p className="admin-muted">Aucune conversation reçue.</p> : null}
        </div>

        {selected ? (
          <section className="support-admin__thread" aria-label={selected.contact_name || selected.user_email}>
            <header>
              <div>
                <h3>{selected.contact_name || 'Candidat'}</h3>
                <a href={`mailto:${selected.user_email}`}>{selected.user_email}</a>
              </div>
              {selected.status === 'open' ? (
                <button type="button" className="btn btn--outline" onClick={closeConversation} disabled={busy}>
                  Clôturer
                </button>
              ) : <span className="admin-status-pill is-draft">Clôturée</span>}
            </header>
            <div className="member-chat__messages" aria-live="polite">
              {messages.map((message) => (
                <article className={`member-chat__message${message.sender_id === selected.user_id ? ' is-own' : ''}`} key={message.id}>
                  <p>{message.body}</p>
                  <time dateTime={message.created_at}>{formatWhen(message.created_at)}</time>
                </article>
              ))}
            </div>
            {selected.status === 'open' ? (
              <form className="member-chat__form" onSubmit={sendMessage}>
                <label className="visually-hidden" htmlFor="support-admin-message">Votre réponse</label>
                <textarea id="support-admin-message" value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} rows={3} placeholder="Votre réponse…" required />
                <button type="submit" className="btn btn--primary" disabled={authLoading || busy || !body.trim()}>
                  {busy ? 'Envoi…' : 'Répondre'}
                </button>
              </form>
            ) : null}
          </section>
        ) : null}
      </div>
    </section>
  )
}
