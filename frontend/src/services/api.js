const API_BASE = '/api';

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export class ApiError extends Error {
  constructor(message, status, code, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function request(path, options = {}) {
  const { headers = {}, body, ...rest } = options;
  const finalHeaders = { ...headers };

  if (body && !(body instanceof FormData) && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: 'same-origin',
      ...rest,
      headers: finalHeaders,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError('Unable to reach the server. Check that the backend is running.', 0, 'network_error');
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message = (data && data.error) || `Request failed (HTTP ${response.status}).`;
    const code = (data && data.code) || 'request_failed';
    if (response.status === 401 && !path.startsWith('/auth/') && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError(message, response.status, code, data);
  }

  return data;
}

function getFilenameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const utfMatch = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch && utfMatch[1]) {
    try {
      return decodeURIComponent(utfMatch[1]);
    } catch {
      return fallback;
    }
  }
  const plainMatch = header.match(/filename="?([^";]+)"?/i);
  return plainMatch && plainMatch[1] ? plainMatch[1] : fallback;
}

async function downloadFile(path, fallbackFilename) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'same-origin' });
  if (!response.ok) {
    let message = `Download failed (HTTP ${response.status}).`;
    try {
      const data = await response.json();
      if (data && data.error) message = data.error;
    } catch {
      // ignore non-JSON error
    }
    if (response.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError(message, response.status, 'download_failed');
  }
  const blob = await response.blob();
  const filename = getFilenameFromDisposition(response.headers.get('content-disposition'), fallbackFilename);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export const api = {
  // Authentication
  getMe: () => request('/auth/me'),
  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password } }),
  register: (username, password) => request('/auth/register', { method: 'POST', body: { username, password } }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword, newPassword) =>
    request('/auth/change-password', {
      method: 'POST',
      body: { current_password: currentPassword, new_password: newPassword },
    }),

  // Dashboard & System
  getHealth: () => request('/health'),
  getDashboardStats: () => request('/dashboard/stats'),
  downloadBackup: () => downloadFile('/system/backup', 'learntrack-backup.db'),
  restoreBackup: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return request('/system/restore', { method: 'POST', body: formData });
  },

  // Playlists
  listPlaylists: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/playlists${suffix}`);
  },
  getPlaylist: (id) => request(`/playlists/${id}`),
  getPlaylistVideos: (id) => request(`/playlists/${id}/videos`),
  importPlaylist: (url) => request('/playlists/import', { method: 'POST', body: { url } }),
  refreshPlaylist: (id) => request(`/playlists/${id}/refresh`, { method: 'POST' }),
  deletePlaylist: (id) => request(`/playlists/${id}`, { method: 'DELETE' }),
  exportPlaylistNotes: (id, fallbackName = 'playlist-notes.zip') =>
    downloadFile(`/playlists/${id}/notes/export`, fallbackName),

  // Videos & Progress
  getVideoProgress: (videoId) => request(`/videos/${videoId}/progress`),
  saveVideoProgress: (videoId, payload, options = {}) =>
    request(`/videos/${videoId}/progress`, {
      method: 'PUT',
      body: payload,
      keepalive: Boolean(options.keepalive),
    }),
  setVideoCompletion: (videoId, isCompleted) =>
    request(`/videos/${videoId}/complete`, {
      method: 'PATCH',
      body: { is_completed: Boolean(isCompleted) },
    }),

  // Notes
  getVideoNote: (videoId, options = {}) =>
    request(`/videos/${videoId}/notes`, { signal: options.signal }),
  saveVideoNote: (videoId, markdownContent, options = {}) => {
    const body = JSON.stringify({ markdown_content: markdownContent });
    const useKeepalive = Boolean(options.keepalive) && body.length < 60000;
    return request(`/videos/${videoId}/notes`, {
      method: 'PUT',
      body: { markdown_content: markdownContent },
      keepalive: useKeepalive,
      signal: options.signal,
    });
  },
  importVideoNoteFile: (videoId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return request(`/videos/${videoId}/notes/import`, {
      method: 'POST',
      body: formData,
    });
  },
  exportVideoNote: (videoId, fallbackName = 'note.md') =>
    downloadFile(`/videos/${videoId}/notes/export`, fallbackName),
  listNotes: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.playlistId) qs.set('playlist_id', String(params.playlistId));
    if (params.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/notes${suffix}`);
  },
  searchNotes: (query, params = {}) => {
    const qs = new URLSearchParams({ q: query });
    if (params.playlistId) qs.set('playlist_id', String(params.playlistId));
    if (params.sort) qs.set('sort', params.sort);
    return request(`/notes/search?${qs.toString()}`);
  },
};
