import React, { useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import WorkspacePage from './pages/WorkspacePage';
import NotesLibraryPage from './pages/NotesLibraryPage';
import LoginPage from './pages/LoginPage';
import { useAuth } from './hooks/useAuth';

export default function App() {
  const { user, checking } = useAuth();
  const [refreshSignal, setRefreshSignal] = useState(0);
  const navigate = useNavigate();

  const handlePlaylistImported = (playlist) => {
    setRefreshSignal((n) => n + 1);
    if (playlist?.id) {
      navigate(`/playlists/${playlist.id}`);
    }
  };

  const handleDatabaseRestored = () => {
    setRefreshSignal((n) => n + 1);
    navigate('/');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-cream text-botanical-heading flex flex-col items-center justify-center gap-3">
        <span className="font-logo italic text-3xl">LearnTrack</span>
        <Loader2 className="w-5 h-5 animate-spin text-botanical-body" />
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Layout
      onPlaylistImported={handlePlaylistImported}
      onDatabaseRestored={handleDatabaseRestored}
    >
      <Routes>
        <Route path="/" element={<DashboardPage refreshSignal={refreshSignal} />} />
        <Route path="/playlists/:playlistId" element={<WorkspacePage />} />
        <Route path="/playlists/:playlistId/videos/:videoId" element={<WorkspacePage />} />
        <Route path="/notes" element={<NotesLibraryPage refreshSignal={refreshSignal} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
