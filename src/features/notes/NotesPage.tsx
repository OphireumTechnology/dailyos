import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  Copy,
  Download,
  Eye,
  FileText,
  Grid,
  List,
  Maximize2,
  Minimize2,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '../../components/ui/Primitives';
import { DEFAULT_NOTE_CATEGORIES } from '../../database/seed/defaults';
import { useActiveDb } from '../../hooks/useAppHooks';
import {
  permanentlyDeleteNote,
  restoreNote,
  saveNote,
  trashNote,
} from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import type { Note } from '../../types/database';
import { renderSafeMarkdown } from '../../utilities/validation';

export const NotesPage: React.FC = () => {
  const db = useActiveDb();
  const pushToast = useUIStore((s) => s.pushToast);

  const notes = useLiveQuery(() => db.notes.orderBy('updatedAt').reverse().toArray(), [db]) ?? [];

  const [folder, setFolder] = useState<'active' | 'favorites' | 'archived' | 'trash'>('active');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [permDeleteId, setPermDeleteId] = useState<string | null>(null);

  const NOTE_COLORS = ['#2563EB', '#10B981', '#F59E0B', '#EF4444', '#7C3AED', '#0891B2', '#64748B'];

  // Local editor draft state with reliable autosave & immediate flush on switch/unmount
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftCategory, setDraftCategory] = useState('Personal');
  const [draftTags, setDraftTags] = useState('');
  const [draftColor, setDraftColor] = useState('#2563EB');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const autosaveTimer = useRef<number | null>(null);
  const pendingDraftRef = useRef<{
    note: Note;
    title: string;
    content: string;
    category: string;
    tags: string;
    color: string;
  } | null>(null);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  const flushPendingSave = () => {
    if (autosaveTimer.current) {
      window.clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    }
    const pending = pendingDraftRef.current;
    if (pending) {
      pendingDraftRef.current = null;
      void saveNote(db, {
        ...pending.note,
        title: pending.title,
        content: pending.content,
        category: pending.category,
        tags: pending.tags.split(',').map((t) => t.trim()).filter(Boolean),
        color: pending.color,
      });
    }
  };

  useEffect(() => {
    return () => {
      flushPendingSave();
    };
  }, []);

  useEffect(() => {
    if (!selectedNote) return;
    setDraftTitle(selectedNote.title);
    setDraftContent(selectedNote.content);
    setDraftCategory(selectedNote.category);
    setDraftTags(selectedNote.tags.join(', '));
    setDraftColor(selectedNote.color);
    setSaveState('saved');
  }, [selectedNote?.id]);

  const scheduleAutosave = (next: {
    title: string;
    content: string;
    category: string;
    tags: string;
    color: string;
  }) => {
    if (!selectedNote) return;
    setSaveState('saving');
    pendingDraftRef.current = { note: selectedNote, ...next };
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(async () => {
      pendingDraftRef.current = null;
      await saveNote(db, {
        ...selectedNote,
        title: next.title,
        content: next.content,
        category: next.category,
        tags: next.tags.split(',').map((t) => t.trim()).filter(Boolean),
        color: next.color,
      });
      setSaveState('saved');
    }, 350);
  };

  const handleCreateNote = async () => {
    const created = await saveNote(db, {
      title: 'Untitled Note',
      content: '',
      category: categoryFilter !== 'all' ? categoryFilter : 'Personal',
      tags: [],
      color: '#2563EB',
      pinned: false,
      favorite: false,
      archived: false,
      trashed: false,
    });
    setFolder('active');
    setSelectedNoteId(created.id);
    setPreviewMode(false);
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (folder === 'trash') return n.trashed;
        if (n.trashed) return false;
        if (folder === 'archived') return n.archived;
        if (n.archived) return false;
        if (folder === 'favorites' && !n.favorite) return false;
        if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
        if (q && !`${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, folder, categoryFilter, search]);

  const exportNoteFile = (note: Note, ext: 'md' | 'txt') => {
    const blob = new Blob([`# ${note.title}\n\n${note.content}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'note'}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const wordCount = draftContent.trim() ? draftContent.trim().split(/\s+/).length : 0;
  const charCount = draftContent.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Notes"
        description="Sanitized Markdown notebook with instant autosave, categories, pinning, and TXT/MD exports."
        actions={
          <Button size="sm" onClick={() => void handleCreateNote()}>
            <Plus className="w-4 h-4" />
            New Note
          </Button>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          {(
            [
              { id: 'active', label: 'All Notes' },
              { id: 'favorites', label: 'Favorites' },
              { id: 'archived', label: 'Archived' },
              { id: 'trash', label: 'Trash' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => { setFolder(f.id); setSelectedNoteId(null); }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                folder === f.id
                  ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes..." className="pl-9" />
          </div>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-auto">
            <option value="all">All Categories</option>
            {DEFAULT_NOTE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5">
            <button
              type="button"
              onClick={() => setLayout('grid')}
              aria-label="Grid view"
              className={`p-1.5 rounded ${layout === 'grid' ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('list')}
              aria-label="List view"
              className={`p-1.5 rounded ${layout === 'list' ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Split Workspace: Notes List + Distraction-free Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {!fullscreen && (
        <div className={selectedNote ? 'lg:col-span-5' : 'lg:col-span-12'}>
          {filteredNotes.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title={folder === 'trash' ? 'Trash is empty' : 'No notes found'}
              description="Capture meeting notes, architecture checklists, commands, or personal thoughts in Markdown."
              action={folder !== 'trash' ? <Button onClick={() => void handleCreateNote()}>Create First Note</Button> : undefined}
            />
          ) : (
            <div
              className={
                layout === 'grid' && !selectedNote
                  ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                  : 'space-y-2.5'
              }
            >
              {filteredNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => {
                    flushPendingSave();
                    setSelectedNoteId(note.id);
                    setPreviewMode(false);
                  }}
                  className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                    selectedNoteId === note.id
                      ? 'border-[#2563EB] bg-blue-50/40 dark:bg-blue-950/30'
                      : 'border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] hover:border-slate-300 dark:hover:border-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: note.color || '#2563EB' }}
                      />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {note.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {note.pinned && <Pin className="w-3.5 h-3.5 text-[#2563EB]" />}
                      {note.favorite && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {note.content || 'Empty note...'}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{note.category}</span>
                    <span className="font-mono">{note.updatedAt.slice(0, 10)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Note Editor Panel */}
        {selectedNote && (
          <div className={`${fullscreen ? 'lg:col-span-12' : 'lg:col-span-7'} rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-5 flex flex-col min-h-[520px] shadow-[0_1px_2px_rgba(15,23,42,0.03)]`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs text-slate-400 font-mono">
                {saveState === 'saving' ? 'Saving...' : 'Saved'} · {wordCount} words · {charCount} chars
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <Button size="sm" variant="ghost" onClick={() => setFullscreen((f) => !f)} title={fullscreen ? 'Exit distraction-free mode' : 'Distraction-free fullscreen'}>
                  {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPreviewMode((p) => !p)}>
                  <Eye className="w-3.5 h-3.5" />
                  {previewMode ? 'Edit' : 'Preview'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await db.notes.update(selectedNote.id, { pinned: !selectedNote.pinned });
                  }}
                  title="Pin note"
                >
                  <Pin className={`w-3.5 h-3.5 ${selectedNote.pinned ? 'text-[#2563EB]' : ''}`} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await db.notes.update(selectedNote.id, { favorite: !selectedNote.favorite });
                  }}
                  title="Favorite note"
                >
                  <Star className={`w-3.5 h-3.5 ${selectedNote.favorite ? 'text-amber-500 fill-amber-500' : ''}`} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(draftContent);
                    pushToast({ title: 'Copied note content', variant: 'info' });
                  }}
                  title="Copy content"
                >
                  <Copy className="w-3.5 h-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => exportNoteFile({ ...selectedNote, title: draftTitle, content: draftContent }, 'md')} title="Export Markdown">
                  <Download className="w-3.5 h-3.5" />
                  .md
                </Button>
                <Button size="sm" variant="ghost" onClick={() => exportNoteFile({ ...selectedNote, title: draftTitle, content: draftContent }, 'txt')} title="Export TXT">
                  .txt
                </Button>
                {!selectedNote.trashed ? (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await db.notes.update(selectedNote.id, { archived: !selectedNote.archived });
                        pushToast({ title: selectedNote.archived ? 'Unarchived note' : 'Archived note', variant: 'info' });
                      }}
                      title="Archive"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await trashNote(db, selectedNote.id);
                        setSelectedNoteId(null);
                        pushToast({ title: 'Moved to Trash', variant: 'info' });
                      }}
                      title="Move to Trash"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-500" />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        await restoreNote(db, selectedNote.id);
                        setSelectedNoteId(null);
                        pushToast({ title: 'Note restored', variant: 'success' });
                      }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setPermDeleteId(selectedNote.id)}>
                      Delete Forever
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-3 flex-1 flex flex-col">
              <Input
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  scheduleAutosave({ title: e.target.value, content: draftContent, category: draftCategory, tags: draftTags, color: draftColor });
                }}
                placeholder="Note title"
                className="text-base font-semibold border-transparent px-0 focus:border-slate-200 dark:focus:border-slate-700 focus:px-3"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  value={draftCategory}
                  onChange={(e) => {
                    setDraftCategory(e.target.value);
                    scheduleAutosave({ title: draftTitle, content: draftContent, category: e.target.value, tags: draftTags, color: draftColor });
                  }}
                >
                  {DEFAULT_NOTE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
                <Input
                  value={draftTags}
                  onChange={(e) => {
                    setDraftTags(e.target.value);
                    scheduleAutosave({ title: draftTitle, content: draftContent, category: draftCategory, tags: e.target.value, color: draftColor });
                  }}
                  placeholder="Tags (comma-separated)"
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Color:</span>
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setDraftColor(c);
                      scheduleAutosave({ title: draftTitle, content: draftContent, category: draftCategory, tags: draftTags, color: c });
                    }}
                    aria-label={`Set note color ${c}`}
                    className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                      draftColor === c ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              {previewMode ? (
                <div
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 p-4 prose prose-sm dark:prose-invert max-w-none overflow-y-auto text-sm leading-relaxed space-y-2 [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-3 [&_pre]:rounded-lg [&_code]:font-mono [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-semibold"
                  dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(draftContent) }}
                />
              ) : (
                <Textarea
                  value={draftContent}
                  onChange={(e) => {
                    setDraftContent(e.target.value);
                    scheduleAutosave({ title: draftTitle, content: e.target.value, category: draftCategory, tags: draftTags, color: draftColor });
                  }}
                  placeholder="Write in Markdown... Supports headings, checklists, lists, and ```code blocks```."
                  className="flex-1 min-h-[300px] font-mono text-xs leading-relaxed"
                />
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!permDeleteId}
        onClose={() => setPermDeleteId(null)}
        onConfirm={async () => {
          if (permDeleteId) {
            await permanentlyDeleteNote(db, permDeleteId);
            setSelectedNoteId(null);
            pushToast({ title: 'Note permanently deleted', variant: 'info' });
          }
        }}
        title="Permanently Delete Note"
        message="This note cannot be recovered after permanent deletion. Continue?"
        confirmLabel="Delete Forever"
      />
    </div>
  );
};
