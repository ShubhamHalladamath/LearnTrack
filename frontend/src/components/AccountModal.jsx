import React, { useState } from 'react';
import { Loader2, KeyRound, LogOut, AlertCircle } from 'lucide-react';
import Modal from './Modal';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

export default function AccountModal({ open, onClose }) {
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    onClose();
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setError('');
    if (!currentPassword || !newPassword) {
      setError('Fill in both your current and new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      showToast('Password updated successfully.', 'success');
      handleClose();
    } catch (err) {
      setError(err.message || 'Could not update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Account Settings"
      subtitle={`Signed in as ${user?.username || ''}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-5">
        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <h3 className="font-heading text-xl font-bold text-botanical-heading flex items-center gap-2">
            <KeyRound className="w-4 h-4" />
            Change Password
          </h3>
          <div>
            <label htmlFor="cp-current" className="block text-xs font-medium text-botanical-heading mb-1">
              Current Password
            </label>
            <input
              id="cp-current"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="lt-input"
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor="cp-new" className="block text-xs font-medium text-botanical-heading mb-1">
              New Password
            </label>
            <input
              id="cp-new"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="lt-input"
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor="cp-confirm" className="block text-xs font-medium text-botanical-heading mb-1">
              Confirm New Password
            </label>
            <input
              id="cp-confirm"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="lt-input"
              disabled={saving}
            />
          </div>

          {error && (
            <div className="rounded-control border border-rust-border bg-rust-soft px-3 py-2 text-xs text-rust flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="lt-btn-primary w-full" disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Update Password
          </button>
        </form>

        <div className="pt-4 border-t border-sage-border flex items-center justify-between gap-3">
          <span className="text-xs text-botanical-soft">Signed in on this browser</span>
          <button
            type="button"
            onClick={() => {
              handleClose();
              logout();
            }}
            className="lt-btn-secondary py-1.5 px-3 text-xs text-rust hover:bg-rust-soft hover:border-rust-border"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </Modal>
  );
}
