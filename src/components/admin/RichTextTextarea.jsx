import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { marked } from 'marked'
import { RichTextContent } from '../RichTextContent'
import { sanitizeRichTextHtml } from '../../lib/richTextHtml'
import { useUniqueId } from '../../hooks/useUniqueId'

function toEditorHtml(value) {
  const source = String(value ?? '')
  if (!source.trim()) return ''
  return sanitizeRichTextHtml(marked.parse(source, { async: false }))
}

function ToolbarButton({ editor, label, title, action, active = false }) {
  return (
    <button
      type="button"
      className={`cms-editor__tool${active ? ' is-active' : ''}`}
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={!editor}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => action(editor)}
    >
      {label}
    </button>
  )
}

export function RichTextTextarea({
  id,
  label,
  value,
  onChange,
  className = '',
  storageKey = '',
  hint = 'Mise en forme : titres, gras, italique, listes, citations et liens.',
}) {
  const generatedId = useUniqueId()
  const editorId = id || generatedId
  const emittedValue = useRef(null)
  const restoredDraftKey = useRef('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [draftStatus, setDraftStatus] = useState('')

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          linkOnPaste: true,
          HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
        },
      }),
    ],
    content: toEditorHtml(value),
    editorProps: {
      attributes: {
        id: editorId,
        class: 'cms-editor__surface',
        'aria-label': label,
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      const nextValue = currentEditor.getHTML()
      emittedValue.current = nextValue
      onChange({ target: { value: nextValue } })
    },
  })

  useEffect(() => {
    if (!editor) return
    if (emittedValue.current === (value ?? '')) {
      emittedValue.current = null
      return
    }

    const nextContent = toEditorHtml(value)
    if (nextContent !== editor.getHTML()) {
      editor.commands.setContent(nextContent, { emitUpdate: false })
    }
  }, [editor, value])

  useEffect(() => {
    if (!storageKey) return
    if (restoredDraftKey.current === storageKey) return
    try {
      const raw = window.localStorage.getItem(`cms-draft:${storageKey}`)
      if (!raw) {
        restoredDraftKey.current = storageKey
        return
      }
      const parsed = JSON.parse(raw)
      if (
        parsed &&
        typeof parsed.value === 'string' &&
        parsed.value !== (value ?? '') &&
        !(value ?? '').trim()
      ) {
        onChange({ target: { value: parsed.value } })
        setDraftStatus('Brouillon local restauré.')
      }
      restoredDraftKey.current = storageKey
    } catch {
      restoredDraftKey.current = storageKey
      setDraftStatus('Impossible de restaurer le brouillon local.')
    }
  }, [storageKey, value, onChange])

  useEffect(() => {
    if (!storageKey) return
    try {
      window.localStorage.setItem(
        `cms-draft:${storageKey}`,
        JSON.stringify({ value: value ?? '', updatedAt: Date.now() }),
      )
      setDraftStatus('Brouillon enregistré sur cet appareil.')
    } catch {
      setDraftStatus('Stockage local indisponible.')
    }
  }, [storageKey, value])

  function setLink() {
    if (!editor) return
    const currentHref = editor.getAttributes('link').href || ''
    const href = window.prompt('Adresse du lien (https://… ou mailto:…)', currentHref)
    if (href === null) return
    const normalizedHref = href.trim()
    if (!normalizedHref) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    if (!/^(https?:\/\/|mailto:)/i.test(normalizedHref)) {
      setDraftStatus('Utilisez une adresse commençant par https://, http:// ou mailto:.')
      return
    }
    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href: normalizedHref })
      .run()
  }

  return (
    <div
      className={`admin-span-2 cms-editor-field ${className}`.trim()}
      data-editor-fullscreen={fullscreen ? 'true' : 'false'}
    >
      <label className="cms-editor__label" htmlFor={editorId}>
        {label}
      </label>
      <div className={`cms-editor ${fullscreen ? 'cms-editor--fullscreen' : ''}`}>
        <div className="cms-editor__toolbar cms-editor__toolbar--sticky" role="toolbar" aria-label={`Outils de mise en forme pour ${label}`}>
          <div className="cms-editor__toolbar-group">
            <label className="cms-editor__format-label" htmlFor={`${editorId}-format`}>
              Style
            </label>
            <select
              id={`${editorId}-format`}
              aria-label="Style de paragraphe"
              value={
                editor?.isActive('heading', { level: 1 })
                  ? 'h1'
                  : editor?.isActive('heading', { level: 2 })
                    ? 'h2'
                    : editor?.isActive('heading', { level: 3 })
                      ? 'h3'
                      : 'paragraph'
              }
              onChange={(event) => {
                if (!editor) return
                const level = Number(event.target.value.slice(1))
                if (event.target.value === 'paragraph') {
                  editor.chain().focus().setParagraph().run()
                } else {
                  editor.chain().focus().toggleHeading({ level }).run()
                }
              }}
            >
              <option value="paragraph">Paragraphe</option>
              <option value="h1">Titre 1</option>
              <option value="h2">Titre 2</option>
              <option value="h3">Titre 3</option>
            </select>
            <ToolbarButton
              editor={editor}
              label={<strong>B</strong>}
              title="Gras (Ctrl+B)"
              active={Boolean(editor?.isActive('bold'))}
              action={(currentEditor) => currentEditor.chain().focus().toggleBold().run()}
            />
            <ToolbarButton
              editor={editor}
              label={<em>I</em>}
              title="Italique (Ctrl+I)"
              active={Boolean(editor?.isActive('italic'))}
              action={(currentEditor) => currentEditor.chain().focus().toggleItalic().run()}
            />
            <ToolbarButton
              editor={editor}
              label={<u>U</u>}
              title="Souligné"
              active={Boolean(editor?.isActive('underline'))}
              action={(currentEditor) => currentEditor.chain().focus().toggleUnderline().run()}
            />
            <ToolbarButton
              editor={editor}
              label={<s>S</s>}
              title="Barré"
              active={Boolean(editor?.isActive('strike'))}
              action={(currentEditor) => currentEditor.chain().focus().toggleStrike().run()}
            />
            <ToolbarButton
              editor={editor}
              label="• Liste"
              title="Liste à puces"
              active={Boolean(editor?.isActive('bulletList'))}
              action={(currentEditor) => currentEditor.chain().focus().toggleBulletList().run()}
            />
            <ToolbarButton
              editor={editor}
              label="1. Liste"
              title="Liste numérotée"
              active={Boolean(editor?.isActive('orderedList'))}
              action={(currentEditor) => currentEditor.chain().focus().toggleOrderedList().run()}
            />
            <ToolbarButton
              editor={editor}
              label="Citation"
              title="Bloc de citation"
              active={Boolean(editor?.isActive('blockquote'))}
              action={(currentEditor) => currentEditor.chain().focus().toggleBlockquote().run()}
            />
            <ToolbarButton
              editor={editor}
              label="Lien"
              title="Ajouter ou modifier un lien"
              active={Boolean(editor?.isActive('link'))}
              action={setLink}
            />
            <ToolbarButton
              editor={editor}
              label="↶"
              title="Annuler"
              action={(currentEditor) => currentEditor.chain().focus().undo().run()}
            />
            <ToolbarButton
              editor={editor}
              label="↷"
              title="Rétablir"
              action={(currentEditor) => currentEditor.chain().focus().redo().run()}
            />
          </div>
          <div className="cms-editor__toolbar-group cms-editor__toolbar-group--right">
            <button type="button" onClick={() => setPreviewOpen((open) => !open)}>
              {previewOpen ? 'Reprendre l’édition' : 'Aperçu'}
            </button>
            <button type="button" onClick={() => setFullscreen((open) => !open)}>
              {fullscreen ? 'Quitter le plein écran' : 'Plein écran'}
            </button>
          </div>
        </div>
        {previewOpen ? (
          <div className="cms-editor__preview">
            <RichTextContent value={value ?? ''} />
          </div>
        ) : (
          <EditorContent editor={editor} />
        )}
      </div>
      <span className="admin-muted">{hint}</span>
      <span className="admin-muted" role="status" aria-live="polite">
        {draftStatus}
      </span>
    </div>
  )
}
