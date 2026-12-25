import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  BookOpen,
  ExternalLink,
  Download,
  Clock,
  FileText,
  Filter,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import NoteEditorPanel from '../components/NoteEditorPanel';
import { NotesLibrarySkeleton } from '../components/LoadingSkeletons';
import { api } from '../services/api';
import { formatRelativeDate } from '../utils/format';
import { useToast } from '../hooks/useToast';

export default function NotesLibraryPage({ refreshSignal }) {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [playlists, setPlaylists] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [playlistFilter, setPlaylistFilter] = useState('');
  const [sortBy, setSortBy] = useState('updated_desc');
  const [selectedNote, setSelectedNote] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsFullscreen(false);
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const loadPlaylists = useCallback(async () => {
    try {
      const res = await api.listPlaylists();
      setPlaylists(res.playlists || []);
    } catch {
      // non-fatal for notes list
    }
  }, []);

  const loadNotes = useCallback(
    async (query, plId, sort) => {
      try {
        setError('');
        setSearching(true);
        const res = query.trim()
          ? await api.searchNotes(query.trim(), { playlistId: plId || undefined, sort })
          : await api.listNotes({ playlistId: plId || undefined, sort });
        const list = res.notes || [];
        setNotes(list);
        setSelectedNote((prev) => {
          if (prev) {
            const match = list.find((n) => n.video_id === prev.video_id);
            if (match) return match;
          }
          return list[0] || null;
        });
      } catch (err) {
        setError(err.message || 'Could not load notes library.');
      } finally {
        setLoading(false);
        setSearching(false);
      }
    },
    []
  );

  useEffect(() => {
    loadPlaylists();
  }, [loadPlaylists, refreshSignal]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadNotes(searchQuery, playlistFilter, sortBy);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, playlistFilter, sortBy, loadNotes, refreshSignal]);

  const handleNoteSaved = useCallback((videoId, savedNote) => {
    const content = savedNote?.markdown_content || '';
    const snippet = content.trim().replace(/\s+/g, ' ').slice(0, 240);
    setNotes((prev) =>
      prev.map((n) =>
        n.video_id === videoId
          ? {
              ...n,
              markdown_content: content,
              updated_at: savedNote.updated_at,
              snippet,
              word_count: content.trim() ? content.trim().split(/\s+/).length : 0,
            }
          : n
      )
    );
  }, []);

  const handleDownload = async (note) => {
    try {
      await api.exportVideoNote(note.video_id, `${note.video_title || 'note'}.md`);
      showToast('Downloaded Markdown note.', 'success');
    } catch (err) {
      showToast(err.message || 'Download failed.', 'error');
    }
  };

  if (loading) return <NotesLibrarySkeleton />;

  return (
    <div className={`${sidebarOpen ? 'max-w-7xl' : 'max-w-[1680px]'} mx-auto px-4 sm:px-6 py-8 space-y-6 transition-[max-width] duration-200`}>
      <div>
        <p className="text-xs uppercase tracking-[0.14em] text-botanical-soft font-medium">
          All Course Notes
        </p>
        <h1 className="font-heading text-4xl sm:text-5xl font-bold text-botanical-heading leading-tight mt-0.5">
          Notes Library
        </h1>
      </div>

      {/* Search & Filters */}
      <section className="lt-card p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-botanical-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search across note content, video titles, and playlists..."
            className="lt-input pl-9"
            aria-label="Search notes"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial sm:w-52">
            <Filter className="w-3.5 h-3.5 text-botanical-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={playlistFilter}
              onChange={(e) => setPlaylistFilter(e.target.value)}
              className="lt-input pl-8 pr-6"
              aria-label="Filter by playlist"
            >
              <option value="">All playlists</option>
              {playlists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.title}
                </option>
              ))}
            </select>
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="lt-input sm:w-44"
            aria-label="Sort notes"
          >
            <option value="updated_desc">Recently modified</option>
            <option value="updated_asc">Oldest modified</option>
            <option value="title_asc">Video title (A–Z)</option>
            <option value="playlist">By playlist order</option>
          </select>
        </div>
      </section>

      {error && (
        <div className="rounded-card border border-rust-border bg-rust-soft px-4 py-3 text-sm text-rust">
          {error}
        </div>
      )}

      {notes.length === 0 ? (
        <div className="lt-card p-10 text-center space-y-3 bg-cream-soft">
          <div className="w-12 h-12 mx-auto rounded-full bg-sage border border-sage-border flex items-center justify-center">
            <BookOpen className="w-6 h-6 text-botanical-heading" />
          </div>
          <h2 className="font-heading text-3xl font-bold text-botanical-heading">
            {searchQuery || playlistFilter ? 'No matching notes found' : 'No study notes yet'}
          </h2>
          <p className="text-sm text-botanical-body max-w-md mx-auto">
            {searchQuery || playlistFilter
              ? 'Adjust your search keyword or playlist filter to see more results.'
              : 'Open any playlist lesson and write Markdown notes—every note automatically appears here.'}
          </p>
          {!searchQuery && !playlistFilter && (
            <Link to="/" className="lt-btn-primary inline-flex">
              Go to Dashboard
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Collapsible Notes list sidebar */}
          {sidebarOpen && (
            <aside className="lg:col-span-4 space-y-2.5 max-h-[760px] overflow-y-auto pr-1" aria-label="Notes list">
              <div className="flex items-center justify-between text-xs text-botanical-soft px-1">
                <span>
                  {notes.length} {notes.length === 1 ? 'note' : 'notes'}
                  {searching ? ' · Updating...' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="lt-btn-ghost py-1 px-2 text-xs text-botanical-heading"
                  title="Collapse notes sidebar"
                  aria-label="Collapse notes sidebar"
                >
                  <PanelLeftClose className="w-4 h-4" />
                  <span className="hidden sm:inline">Collapse</span>
                </button>
              </div>
              {notes.map((note) => {
                const isSelected = selectedNote?.video_id === note.video_id;
                return (
                  <button
                    key={note.video_id}
                    type="button"
                    onClick={() => setSelectedNote(note)}
                    className={`w-full text-left lt-card p-3.5 space-y-1.5 transition-colors ${
                      isSelected
                        ? 'border-primary bg-surfaceHover'
                        : 'hover:border-sage-dark hover:bg-surfaceHover/50 bg-cream-soft'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-heading text-lg font-bold text-botanical-heading leading-snug line-clamp-1">
                        #{note.video_position} · {note.video_title}
                      </h3>
                      <FileText className="w-4 h-4 text-botanical-soft shrink-0 mt-0.5" />
                    </div>
                    <p className="text-[11px] font-medium text-botanical-body truncate">
                      {note.playlist_title}
                    </p>
                    <p className="text-xs text-botanical-soft line-clamp-2 leading-relaxed">
                      {note.snippet || 'Empty note'}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-botanical-soft pt-1 border-t border-sage-border/60">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatRelativeDate(note.updated_at)}
                      </span>
                      <span className="font-mono">{note.word_count} words</span>
                    </div>
                  </button>
                );
              })}
            </aside>
          )}

          {/* Note Viewer / Editor */}
          <div
            className={
              isFullscreen
                ? 'fixed inset-0 z-50 bg-cream p-3 sm:p-5 overflow-y-auto flex flex-col gap-3'
                : `${sidebarOpen ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-3 min-w-0`
            }
          >
            {selectedNote && (
              <>
                <div className="lt-card px-4 py-3 bg-cream-soft flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {!sidebarOpen && !isFullscreen && (
                      <button
                        type="button"
                        onClick={() => setSidebarOpen(true)}
                        className="lt-btn-secondary py-1.5 px-2.5 text-xs shrink-0"
                        title="Show notes sidebar"
                        aria-label="Show notes sidebar"
                      >
                        <PanelLeftOpen className="w-4 h-4" />
                        <span className="hidden sm:inline">Notes ({notes.length})</span>
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-botanical-soft truncate">
                        {selectedNote.playlist_title} · Lesson #{selectedNote.video_position}
                      </p>
                      <h2 className="font-heading text-2xl font-bold text-botanical-heading truncate">
                        {selectedNote.video_title}
                      </h2>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsFullscreen((v) => !v)}
                      className="lt-btn-secondary py-1.5 px-2.5 text-xs"
                      title={isFullscreen ? 'Exit fullscreen (Esc)' : 'Expand note fullscreen'}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Expand note fullscreen'}
                    >
                      {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(selectedNote)}
                      className="lt-btn-secondary py-1.5 px-3 text-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">Download .md</span>
                    </button>
                    <Link
                      to={`/playlists/${selectedNote.playlist_id}/videos/${selectedNote.video_id}`}
                      className="lt-btn-primary py-1.5 px-3 text-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Video
                    </Link>
                  </div>
                </div>

                <div className={isFullscreen ? 'flex-1 flex flex-col min-h-0' : ''}>
                  <NoteEditorPanel
                    video={{
                      id: selectedNote.video_id,
                      title: selectedNote.video_title,
                      playlist_id: selectedNote.playlist_id,
                    }}
                    onNoteSaved={handleNoteSaved}
                    onTimestampClick={(seconds) => {
                      setIsFullscreen(false);
                      navigate(`/playlists/${selectedNote.playlist_id}/videos/${selectedNote.video_id}?t=${seconds}`);
                    }}
                    initialMode="preview"
                    compact={!isFullscreen}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
