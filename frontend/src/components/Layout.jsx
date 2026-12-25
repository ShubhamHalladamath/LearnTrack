import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen,
  LayoutDashboard,
  Plus,
  Database,
  Menu,
  X,
  Moon,
  Sun,
  User,
  LogOut,
} from 'lucide-react';
import ImportPlaylistModal from './ImportPlaylistModal';
import BackupRestoreModal from './BackupRestoreModal';
import AccountModal from './AccountModal';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';

export default function Layout({ children, onPlaylistImported, onDatabaseRestored }) {
  const [importOpen, setImportOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isDark, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const location = useLocation();
  const isWorkspace = location.pathname.startsWith('/playlists/');

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-2 rounded-control px-3 py-1.5 text-sm transition-colors ${
      isActive
        ? 'bg-sage text-botanical-deep font-medium border border-sage-border'
        : 'text-botanical-body hover:bg-sage/60 hover:text-botanical-deep border border-transparent'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-cream text-botanical-body">
      <header className="sticky top-0 z-40 bg-cream-soft/95 backdrop-blur-sm border-b border-sage-border">
        <div className={`mx-auto flex items-center justify-between gap-4 px-4 sm:px-6 h-16 ${isWorkspace ? 'max-w-[1680px]' : 'max-w-7xl'}`}>
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              <span className="w-8 h-8 rounded-control bg-primary text-primary-fg flex items-center justify-center font-logo italic font-bold text-lg leading-none">
                L
              </span>
              <span className="font-logo italic font-semibold text-2xl text-botanical-heading tracking-tight group-hover:text-botanical-deep transition-colors">
                LearnTrack
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1.5" aria-label="Primary navigation">
              <NavLink to="/" end className={navLinkClass}>
                <LayoutDashboard className="w-4 h-4" />
                Dashboard
              </NavLink>
              <NavLink to="/notes" className={navLinkClass}>
                <BookOpen className="w-4 h-4" />
                Notes Library
              </NavLink>
            </nav>
          </div>

          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="lt-btn-secondary p-2"
              title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="lt-btn-secondary py-1.5 px-3 text-xs sm:text-sm"
              title="Database backup and restore"
            >
              <Database className="w-4 h-4" />
              <span className="hidden lg:inline">Backup</span>
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="lt-btn-primary py-1.5 px-3.5 text-sm"
            >
              <Plus className="w-4 h-4" />
              Import Playlist
            </button>
            {user && (
              <div className="flex items-center gap-1 pl-2 ml-1 border-l border-sage-border">
                <button
                  type="button"
                  onClick={() => setAccountOpen(true)}
                  className="lt-btn-ghost py-1.5 px-2.5 text-xs font-medium text-botanical-heading"
                  title="Account settings & password"
                >
                  <User className="w-4 h-4" />
                  <span className="max-w-[110px] truncate">{user.username}</span>
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="lt-btn-ghost p-1.5 text-botanical-soft hover:text-rust"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="flex md:hidden items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              className="lt-btn-ghost p-2"
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lt-btn-ghost p-2"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-sage-border bg-cream-soft px-4 py-3 space-y-2">
            <NavLink to="/" end className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </NavLink>
            <NavLink to="/notes" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
              <BookOpen className="w-4 h-4" />
              Notes Library
            </NavLink>
            <div className="pt-2 border-t border-sage-border flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setImportOpen(true);
                }}
                className="lt-btn-primary w-full"
              >
                <Plus className="w-4 h-4" />
                Import Playlist
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setBackupOpen(true);
                }}
                className="lt-btn-secondary w-full"
              >
                <Database className="w-4 h-4" />
                Database Backup & Restore
              </button>
              {user && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setAccountOpen(true);
                    }}
                    className="lt-btn-secondary flex-1"
                  >
                    <User className="w-4 h-4" />
                    {user.username}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    className="lt-btn-secondary text-rust"
                  >
                    <LogOut className="w-4 h-4" />
                    Out
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {!isWorkspace && (
        <footer className="border-t border-sage-border bg-cream-soft/70 mt-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-botanical-soft">
            <span className="font-logo italic text-sm text-botanical-heading">LearnTrack</span>
            <span>Personal study workspace · Local SQLite archive</span>
          </div>
        </footer>
      )}

      <ImportPlaylistModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(playlist) => {
          setImportOpen(false);
          if (onPlaylistImported) onPlaylistImported(playlist);
        }}
      />

      <BackupRestoreModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        onRestored={() => {
          setBackupOpen(false);
          if (onDatabaseRestored) onDatabaseRestored();
        }}
      />

      <AccountModal open={accountOpen} onClose={() => setAccountOpen(false)} />
    </div>
  );
}
