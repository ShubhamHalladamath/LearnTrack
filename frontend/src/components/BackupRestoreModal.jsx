import React, { useRef, useState } from 'react';
import { Download, Upload, AlertTriangle, Loader2 } from 'lucide-react';
import Modal from './Modal';
import { api } from '../services/api';
import { useToast } from '../hooks/useToast';

export default function BackupRestoreModal({ open, onClose, onRestored }) {
  const fileInputRef = useRef(null);
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState('');
  const { showToast } = useToast();

  const handleBackup = async () => {
    setDownloading(true);
    setError('');
    try {
      const filename = await api.downloadBackup();
      showToast(`Backup saved as ${filename}.`, 'success');
    } catch (err) {
      setError(err.message || 'Failed to download backup.');
    } finally {
      setDownloading(false);
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const confirmed = window.confirm(
      `Restore database from "${file.name}"? This will replace your current playlists, progress, and notes. Make sure you have a backup first.`
    );
    if (!confirmed) return;

    setRestoring(true);
    setError('');
    try {
      await api.restoreBackup(file);
      showToast('Database restored successfully.', 'success');
      if (onRestored) onRestored();
    } catch (err) {
      setError(err.message || 'Database restore failed.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Database Backup & Restore"
      subtitle="Uses SQLite’s online backup API so WAL transactions are captured safely."
      maxWidth="max-w-lg"
    >
      <div className="space-y-5">
        <section className="rounded-control border border-sage-border bg-cream p-4 space-y-2.5">
          <h3 className="font-heading text-xl font-bold text-botanical-heading">Export Backup</h3>
          <p className="text-sm text-botanical-body leading-relaxed">
            Download a consistent snapshot of your SQLite database containing all playlists, videos, playback progress, and Markdown notes.
          </p>
          <button type="button" onClick={handleBackup} disabled={downloading || restoring} className="lt-btn-primary">
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Download SQLite Backup (.db)
          </button>
        </section>

        <section className="rounded-control border border-sage-border bg-cream p-4 space-y-2.5">
          <h3 className="font-heading text-xl font-bold text-botanical-heading">Restore Backup</h3>
          <p className="text-sm text-botanical-body leading-relaxed">
            Upload a previously exported LearnTrack <code className="font-mono text-xs bg-cream-deep px-1 rounded">.db</code> file. The server checks SQLite integrity and table structure before replacing data.
          </p>
          <div className="flex items-start gap-2 text-xs text-rust bg-rust-soft border border-rust-border rounded-control p-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Restoring replaces all current records immediately. Export a backup first if you want to preserve recent notes.</span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".db,.sqlite,.sqlite3"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={downloading || restoring}
            className="lt-btn-secondary"
          >
            {restoring ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Choose Backup File to Restore
          </button>
        </section>

        {error && (
          <p className="text-sm text-rust bg-rust-soft border border-rust-border rounded-control px-3 py-2">{error}</p>
        )}
      </div>
    </Modal>
  );
}
