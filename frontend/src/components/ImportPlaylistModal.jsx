import React, { useState } from 'react';
import { Link2, Loader2, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Modal from './Modal';
import { api } from '../services/api';
import { useToast } from '../hooks/useToast';

export default function ImportPlaylistModal({ open, onClose, onImported }) {
  const [url, setUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [duplicateId, setDuplicateId] = useState(null);
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleClose = () => {
    if (submitting) return;
    setError('');
    setDuplicateId(null);
    onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setError('Please enter a YouTube playlist URL.');
      return;
    }

    setSubmitting(true);
    setError('');
    setDuplicateId(null);
    try {
      const result = await api.importPlaylist(trimmed);
      const playlist = result.playlist;
      showToast(`Imported "${playlist.title}" (${playlist.total_videos} videos).`, 'success');
      setUrl('');
      if (onImported) {
        onImported(playlist);
      } else {
        onClose();
        navigate(`/playlists/${playlist.id}`);
      }
    } catch (err) {
      setError(err.message || 'Could not import playlist.');
      if (err.code === 'duplicate_playlist' && err.data && err.data.playlist_id) {
        setDuplicateId(err.data.playlist_id);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Import YouTube Playlist"
      subtitle="Paste a public or unlisted YouTube playlist URL to add all its lessons to your library."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="playlist-url-input" className="block text-sm font-medium text-botanical-heading mb-1.5">
            Playlist URL
          </label>
          <div className="relative">
            <Link2 className="w-4 h-4 text-botanical-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="playlist-url-input"
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError('');
              }}
              placeholder="https://www.youtube.com/playlist?list=PL..."
              className="lt-input pl-9"
              autoFocus
              disabled={submitting}
            />
          </div>
          <p className="text-xs text-botanical-soft mt-1.5">
            Supports full playlist URLs and watch links containing <code className="font-mono bg-cream-deep px-1 rounded">?list=...</code>.
          </p>
        </div>

        {error && (
          <div className="rounded-control border border-rust-border bg-rust-soft px-3.5 py-2.5 text-sm text-rust flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <p>{error}</p>
              {duplicateId && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/playlists/${duplicateId}`);
                  }}
                  className="underline font-medium text-botanical-deep hover:text-botanical-heading"
                >
                  Open existing playlist
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-sage-border/70">
          <button type="button" onClick={handleClose} className="lt-btn-secondary" disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="lt-btn-primary" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Importing...
              </>
            ) : (
              'Import Playlist'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
