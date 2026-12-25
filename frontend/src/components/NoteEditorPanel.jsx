import React, { useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import Editor from '@monaco-editor/react';
import {
  Heading1,
  Heading2,
  Bold,
  Italic,
  List,
  ListOrdered,
  CheckSquare,
  Table,
  Code2,
  Link2,
  Image,
  Clock,
  Copy,
  Download,
  Upload,
  Columns2,
  Eye,
  Edit3,
  Check,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import MarkdownPreview from './MarkdownPreview';
import ConfirmDialog from './ConfirmDialog';
import { api } from '../services/api';
import { VINTAGE_MONACO_LIGHT, VINTAGE_MONACO_DARK } from '../utils/monacoSetup';
import { formatDuration } from '../utils/format';
import { useToast } from '../hooks/useToast';
import { useTheme } from '../hooks/useTheme';

const MAX_NOTE_SIZE_BYTES = 2 * 1024 * 1024;
const AUTOSAVE_DELAY_MS = 750;

const NoteEditorPanel = forwardRef(function NoteEditorPanel(
  {
    video,
    getCurrentVideoTime,
    onTimestampClick,
    onNoteSaved,
    initialMode = 'split',
    compact = false,
  },
  ref
) {
  const { showToast } = useToast();
  const { isDark } = useTheme();
  const activeMonacoTheme = isDark ? VINTAGE_MONACO_DARK : VINTAGE_MONACO_LIGHT;
  const monacoRef = useRef(null);
  const [mode, setMode] = useState(initialMode);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [saveState, setSaveState] = useState('saved'); // 'saved' | 'saving' | 'dirty' | 'error'
  const [saveError, setSaveError] = useState('');
  const [pendingImportFile, setPendingImportFile] = useState(null);
  const [importing, setImporting] = useState(false);

  const editorRef = useRef(null);
  const fileInputRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const activeVideoIdRef = useRef(video?.id ?? null);
  const lastLoadedVideoIdRef = useRef(null);
  const dirtyRef = useRef(false);
  const contentByVideoRef = useRef(new Map());
  const saveSeqByVideoRef = useRef(new Map());
  const latestAppliedSeqRef = useRef(new Map());
  const onNoteSavedRef = useRef(onNoteSaved);

  useEffect(() => {
    onNoteSavedRef.current = onNoteSaved;
  }, [onNoteSaved]);

  const clearDebounce = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  };

  const persistNote = useCallback(async (videoId, text, options = {}) => {
    if (!videoId) return;

    const seq = (saveSeqByVideoRef.current.get(videoId) || 0) + 1;
    saveSeqByVideoRef.current.set(videoId, seq);

    if (activeVideoIdRef.current === videoId) {
      setSaveState('saving');
      setSaveError('');
    }

    try {
      const res = await api.saveVideoNote(videoId, text, { keepalive: Boolean(options.keepalive) });
      const applied = latestAppliedSeqRef.current.get(videoId) || 0;
      if (seq < applied) {
        // Ignore stale out-of-order response
        return;
      }
      latestAppliedSeqRef.current.set(videoId, seq);

      // Only mark clean if content hasn't changed again while saving
      if (contentByVideoRef.current.get(videoId) === text) {
        if (activeVideoIdRef.current === videoId) {
          dirtyRef.current = false;
          setSaveState('saved');
          setSaveError('');
        }
      }

      if (onNoteSavedRef.current && res?.note) {
        onNoteSavedRef.current(videoId, res.note);
      }
    } catch (err) {
      if (activeVideoIdRef.current === videoId) {
        setSaveState('error');
        setSaveError(err.message || 'Save failed');
      }
    }
  }, []);

  const flushActiveNote = useCallback(
    (options = {}) => {
      clearDebounce();
      const vid = activeVideoIdRef.current;
      if (!vid || !dirtyRef.current) return;
      const latestText = contentByVideoRef.current.get(vid) ?? '';
      persistNote(vid, latestText, options);
    },
    [persistNote]
  );

  // Load note when active video changes (never letting a late response overwrite another video)
  useEffect(() => {
    const newVideoId = video?.id ?? null;
    const prevVideoId = lastLoadedVideoIdRef.current;

    if (prevVideoId && prevVideoId !== newVideoId && dirtyRef.current) {
      clearDebounce();
      const prevText = contentByVideoRef.current.get(prevVideoId) ?? '';
      dirtyRef.current = false;
      persistNote(prevVideoId, prevText, { keepalive: true });
    }

    activeVideoIdRef.current = newVideoId;
    lastLoadedVideoIdRef.current = newVideoId;

    if (!newVideoId) {
      setContent('');
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setSaveState('saved');
    setSaveError('');
    dirtyRef.current = false;

    api
      .getVideoNote(newVideoId, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted || activeVideoIdRef.current !== newVideoId) return;
        const loaded = res?.note?.markdown_content ?? '';
        contentByVideoRef.current.set(newVideoId, loaded);
        setContent(loaded);
        setSaveState('saved');
        setLoading(false);
      })
      .catch((err) => {
        if (err && err.name === 'AbortError') return;
        if (activeVideoIdRef.current !== newVideoId) return;
        setLoading(false);
        setSaveState('error');
        setSaveError(err.message || 'Could not load note.');
      });

    return () => {
      controller.abort();
    };
  }, [video?.id, persistNote]);

  // Flush dirty note on tab hide / close
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushActiveNote({ keepalive: true });
      }
    };
    const handlePageHide = () => {
      flushActiveNote({ keepalive: true });
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      flushActiveNote({ keepalive: true });
    };
  }, [flushActiveNote]);

  const handleContentChange = useCallback(
    (nextValue) => {
      const value = nextValue ?? '';
      const vid = activeVideoIdRef.current;
      setContent(value);
      if (!vid) return;

      contentByVideoRef.current.set(vid, value);
      dirtyRef.current = true;
      setSaveState('dirty');
      setSaveError('');

      clearDebounce();
      debounceTimerRef.current = setTimeout(() => {
        persistNote(vid, value);
      }, AUTOSAVE_DELAY_MS);
    },
    [persistNote]
  );

  const insertText = useCallback(
    (before, after = '', placeholder = '') => {
      const editor = editorRef.current;
      if (editor && mode !== 'preview') {
        const selection = editor.getSelection();
        const model = editor.getModel();
        if (selection && model) {
          const selected = model.getValueInRange(selection) || placeholder;
          const text = `${before}${selected}${after}`;
          editor.executeEdits('toolbar', [{ range: selection, text, forceMoveMarkers: true }]);
          editor.focus();
          return;
        }
      }
      // Fallback if in Preview mode or Monaco not yet mounted
      if (mode === 'preview') setMode('split');
      const next = `${content}${content && !content.endsWith('\n') ? '\n' : ''}${before}${placeholder}${after}`;
      handleContentChange(next);
    },
    [content, handleContentChange, mode]
  );

  const insertTimestamp = useCallback(() => {
    const rawTime = getCurrentVideoTime ? Number(getCurrentVideoTime()) || 0 : 0;
    const secs = Math.max(0, Math.floor(rawTime));
    const formatted = formatDuration(secs);
    insertText(`[${formatted}](timestamp:${secs}) `, '', '');
  }, [getCurrentVideoTime, insertText]);

  useImperativeHandle(ref, () => ({
    insertCurrentTimestamp() {
      if (mode === 'preview') setMode('split');
      insertTimestamp();
      setTimeout(() => editorRef.current?.focus(), 60);
    },
    saveNow() {
      flushActiveNote();
    },
    focusEditor() {
      if (mode === 'preview') setMode('edit');
      setTimeout(() => editorRef.current?.focus(), 60);
    },
  }));

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(content);
      showToast('Markdown copied to clipboard.', 'success');
    } catch {
      showToast('Could not copy to clipboard.', 'error');
    }
  };

  const handleDownloadNote = async () => {
    if (!video?.id) return;
    try {
      if (dirtyRef.current) {
        await persistNote(video.id, content);
      }
      await api.exportVideoNote(video.id, `${video.title || 'note'}.md`);
      showToast('Downloaded Markdown note.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to download note.', 'error');
    }
  };

  const handleImportFileSelected = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > MAX_NOTE_SIZE_BYTES) {
      showToast('Selected file exceeds the 2 MB note size limit.', 'error');
      return;
    }

    if (content.trim()) {
      setPendingImportFile(file);
    } else {
      performImportFile(file);
    }
  };

  const performImportFile = async (file) => {
    if (!video?.id || !file) return;
    setImporting(true);
    try {
      clearDebounce();
      const res = await api.importVideoNoteFile(video.id, file);
      const importedText = res?.note?.markdown_content ?? '';
      contentByVideoRef.current.set(video.id, importedText);
      dirtyRef.current = false;
      setContent(importedText);
      setSaveState('saved');
      if (onNoteSavedRef.current && res?.note) {
        onNoteSavedRef.current(video.id, res.note);
      }
      showToast(`Imported "${file.name}".`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to import Markdown file.', 'error');
    } finally {
      setImporting(false);
      setPendingImportFile(null);
    }
  };

  const toolbarBtnClass =
    'p-1.5 rounded-control text-botanical-heading hover:bg-sage/70 transition-colors disabled:opacity-40';

  const handleEditorMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    monacoRef.current = monacoInstance;
    monacoInstance.editor.setTheme(activeMonacoTheme);

    // Ctrl/Cmd + S to force save immediately
    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyS, () => {
      flushActiveNote();
    });
    // Ctrl/Cmd + Shift + T to insert current timestamp
    if (getCurrentVideoTime) {
      editor.addCommand(
        monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyMod.Shift | monacoInstance.KeyCode.KeyT,
        () => {
          const secs = Math.max(0, Math.floor(Number(getCurrentVideoTime()) || 0));
          const formatted = formatDuration(secs);
          const selection = editor.getSelection();
          if (selection) {
            editor.executeEdits('timestamp-shortcut', [
              { range: selection, text: `[${formatted}](timestamp:${secs}) `, forceMoveMarkers: true },
            ]);
          }
        }
      );
    }
  };

  useEffect(() => {
    if (monacoRef.current) {
      monacoRef.current.editor.setTheme(activeMonacoTheme);
    }
  }, [activeMonacoTheme]);

  const editorHeight = compact ? 'min-h-[420px]' : 'min-h-[440px]';

  return (
    <section className="lt-card overflow-hidden flex flex-col">
      {/* Header row with mode switcher & save status */}
      <div className="px-4 py-2.5 bg-cream border-b border-sage-border flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h3 className="font-heading text-xl font-bold text-botanical-heading">Study Notes</h3>
          <div className="flex items-center gap-1.5 text-xs">
            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1 text-botanical-soft">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Saving...
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1 text-botanical-body">
                <Check className="w-3.5 h-3.5" />
                All changes saved
              </span>
            )}
            {saveState === 'dirty' && (
              <span className="text-botanical-soft">Unsaved changes...</span>
            )}
            {saveState === 'error' && (
              <button
                type="button"
                onClick={() => flushActiveNote()}
                className="inline-flex items-center gap-1 text-rust hover:underline font-medium"
                title={saveError}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                Save failed — retry
                <RefreshCw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-control border border-sage-border bg-cream-soft p-0.5">
            {[
              { id: 'edit', label: 'Edit', icon: Edit3 },
              { id: 'split', label: 'Split', icon: Columns2 },
              { id: 'preview', label: 'Preview', icon: Eye },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  mode === id
                    ? 'bg-primary text-primary-fg'
                    : 'text-botanical-body hover:text-botanical-deep'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Markdown toolbar */}
      <div className="px-3 py-1.5 bg-sage-light/70 border-b border-sage-border flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-0.5">
          <button type="button" className={toolbarBtnClass} title="Heading 1" onClick={() => insertText('# ', '', 'Heading')}>
            <Heading1 className="w-4 h-4" />
          </button>
          <button type="button" className={toolbarBtnClass} title="Heading 2" onClick={() => insertText('## ', '', 'Section')}>
            <Heading2 className="w-4 h-4" />
          </button>
          <span className="w-px h-4 bg-sage-border mx-1" />
          <button type="button" className={toolbarBtnClass} title="Bold" onClick={() => insertText('**', '**', 'bold text')}>
            <Bold className="w-4 h-4" />
          </button>
          <button type="button" className={toolbarBtnClass} title="Italic" onClick={() => insertText('*', '*', 'italic text')}>
            <Italic className="w-4 h-4" />
          </button>
          <span className="w-px h-4 bg-sage-border mx-1" />
          <button type="button" className={toolbarBtnClass} title="Bullet list" onClick={() => insertText('- ', '', 'List item')}>
            <List className="w-4 h-4" />
          </button>
          <button type="button" className={toolbarBtnClass} title="Numbered list" onClick={() => insertText('1. ', '', 'Step one')}>
            <ListOrdered className="w-4 h-4" />
          </button>
          <button type="button" className={toolbarBtnClass} title="Checklist item" onClick={() => insertText('- [ ] ', '', 'Task')}>
            <CheckSquare className="w-4 h-4" />
          </button>
          <span className="w-px h-4 bg-sage-border mx-1" />
          <button
            type="button"
            className={toolbarBtnClass}
            title="Insert table"
            onClick={() =>
              insertText('\n| Concept | Notes |\n| --- | --- |\n| ', ' | Description |\n', 'Term')
            }
          >
            <Table className="w-4 h-4" />
          </button>
          <button
            type="button"
            className={toolbarBtnClass}
            title="Code block"
            onClick={() => insertText('\n```python\n', '\n```\n', '# code here')}
          >
            <Code2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            className={toolbarBtnClass}
            title="Insert link"
            onClick={() => insertText('[', '](https://example.com)', 'link text')}
          >
            <Link2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            className={toolbarBtnClass}
            title="Insert image URL"
            onClick={() => insertText('![', '](https://example.com/image.png)', 'alt text')}
          >
            <Image className="w-4 h-4" />
          </button>

          {getCurrentVideoTime && (
            <>
              <span className="w-px h-4 bg-sage-border mx-1" />
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-control bg-cream border border-sage-border px-2 py-1 text-xs font-medium text-botanical-deep hover:bg-sage transition-colors"
                title="Insert current video timestamp (t)"
                onClick={insertTimestamp}
              >
                <Clock className="w-3.5 h-3.5" />
                Timestamp
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button type="button" className={toolbarBtnClass} title="Copy Markdown" onClick={handleCopyMarkdown}>
            <Copy className="w-4 h-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt"
            className="hidden"
            onChange={handleImportFileSelected}
          />
          <button
            type="button"
            className={toolbarBtnClass}
            title="Import .md file"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing || !video}
          >
            <Upload className="w-4 h-4" />
          </button>
          <button
            type="button"
            className={toolbarBtnClass}
            title="Download .md file"
            onClick={handleDownloadNote}
            disabled={!video}
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Editor & Preview panes */}
      {loading ? (
        <div className="p-6 space-y-3 bg-cream-soft min-h-[360px]">
          <div className="lt-skeleton h-6 w-48" />
          <div className="lt-skeleton h-4 w-full" />
          <div className="lt-skeleton h-4 w-5/6" />
          <div className="lt-skeleton h-4 w-2/3" />
        </div>
      ) : (
        <div
          className={`grid flex-1 ${
            mode === 'split' ? 'grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-sage-border' : 'grid-cols-1'
          }`}
        >
          {mode !== 'preview' && (
            <div className={`${editorHeight} bg-cream-deep relative`}>
              <Editor
                height="100%"
                defaultLanguage="markdown"
                theme={activeMonacoTheme}
                value={content}
                onChange={handleContentChange}
                onMount={handleEditorMount}
                loading={
                  <div className="p-6 text-sm text-botanical-soft flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading editor...
                  </div>
                }
                options={{
                  fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
                  fontSize: 13.5,
                  lineHeight: 22,
                  wordWrap: 'on',
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  renderLineHighlight: 'line',
                  padding: { top: 14, bottom: 18 },
                  automaticLayout: true,
                  tabSize: 2,
                  quickSuggestions: false,
                  lineNumbersMinChars: 3,
                  overviewRulerBorder: false,
                }}
              />
            </div>
          )}

          {mode !== 'edit' && (
            <div className={`${editorHeight} bg-cream overflow-y-auto px-5 py-4`}>
              <MarkdownPreview content={content} onTimestampClick={onTimestampClick} />
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingImportFile)}
        onClose={() => setPendingImportFile(null)}
        onConfirm={() => performImportFile(pendingImportFile)}
        loading={importing}
        variant="primary"
        title="Replace existing note?"
        message={`Importing "${pendingImportFile?.name || ''}" will replace the current note for this video. Download your existing note first if you want a copy.`}
        confirmLabel="Replace Note"
      />
    </section>
  );
});

export default NoteEditorPanel;
