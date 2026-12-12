import { useState } from 'react'
import { supabase } from '../../lib/supabase'

function sanitizeName(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export function PdfFilePickerField({ value, onChange, storageFolder = 'job-offers' }) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)
  const url = String(value ?? '').trim()

  async function uploadFile(file) {
    if (!file) return
    if (!supabase) {
      setStatus({ type: 'error', text: 'Supabase n’est pas configuré.' })
      return
    }
    if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf')) {
      setStatus({ type: 'error', text: 'Choisissez un fichier PDF valide.' })
      return
    }

    setBusy(true)
    setStatus(null)
    const name = sanitizeName(file.name) || 'document'
    const path = `${storageFolder}/${Date.now()}-${name}.pdf`
    const { error: uploadError } = await supabase.storage.from('site-media').upload(path, file, {
      cacheControl: '3600',
      contentType: 'application/pdf',
      upsert: false,
    })

    if (uploadError) {
      setBusy(false)
      setStatus({ type: 'error', text: uploadError.message })
      return
    }

    const { data } = supabase.storage.from('site-media').getPublicUrl(path)
    onChange({ target: { value: data.publicUrl } })
    setBusy(false)
    setStatus({ type: 'success', text: 'PDF téléversé et URL renseignée.' })
  }

  return (
    <div className="file-picker-field admin-span-2">
      <label>
        Fichier PDF (facultatif)
        <input
          value={value ?? ''}
          onChange={onChange}
          placeholder="https://... ou téléversez un PDF"
        />
      </label>
      <div className="file-picker-field__tools">
        <label className="btn btn--outline file-picker-field__upload">
          {busy ? 'Téléversement…' : 'Téléverser un PDF'}
          <input
            type="file"
            accept=".pdf,application/pdf"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) uploadFile(file)
              event.target.value = ''
            }}
          />
        </label>
        <span className="admin-muted">Document téléchargeable depuis la fiche publique de l’offre.</span>
      </div>
      {url ? (
        <a className="file-picker-field__link" href={url} target="_blank" rel="noreferrer noopener">
          Ouvrir le PDF actuel
        </a>
      ) : null}
      {status ? (
        <p className={status.type === 'error' ? 'admin-error' : 'admin-muted'} role={status.type === 'error' ? 'alert' : 'status'}>
          {status.text}
        </p>
      ) : null}
    </div>
  )
}
