import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { VisualConfigProvider } from './contexts/VisualConfigContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { GoogleDriveProvider } from './contexts/GoogleDriveContext';
import { SoundProvider } from './contexts/SoundContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLayout } from './components/PublicLayout';
import { HomePage } from './pages/public/HomePage';
import { ProjectsPage } from './pages/public/ProjectsPage';
import { ProjectDetailPage } from './pages/public/ProjectDetailPage';
import { InnovationsPage } from './pages/public/InnovationsPage';
import { TechnologyPage } from './pages/public/TechnologyPage';
import { GalleryPage } from './pages/public/GalleryPage';
import { UpdatesPage } from './pages/public/UpdatesPage';
import { SoftwareUpdatesPage } from './pages/public/SoftwareUpdatesPage';
import { AboutPage } from './pages/public/AboutPage';
import { ContactPage } from './pages/public/ContactPage';
import { ChatHubPage } from './pages/public/ChatHubPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminVisualEditor } from './pages/admin/AdminVisualEditor';
import { FrankoMusicPlayer } from './components/FrankoMusicPlayer';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <ThemeProvider>
            <GoogleDriveProvider>
              <VisualConfigProvider>
                <SoundProvider>
              <BrowserRouter>
              <FrankoMusicPlayer />
              <Routes>
                {/* Environment B — Public Innovation Hub */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/projects/:slug" element={<ProjectDetailPage />} />
                  <Route path="/innovations" element={<InnovationsPage />} />
                  <Route path="/technology" element={<TechnologyPage />} />
                  <Route path="/gallery" element={<GalleryPage />} />
                  <Route path="/updates" element={<UpdatesPage />} />
                  <Route path="/software-updates" element={<SoftwareUpdatesPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/chat-hub" element={<ChatHubPage />} />
                  <Route path="/subscribe" element={<ChatHubPage />} />
                </Route>

                {/* Environment A — Private Admin Headquarters */}
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                <Route path="/admin/visual-editor" element={<AdminVisualEditor />} />
                <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
              </SoundProvider>
            </VisualConfigProvider>
            </GoogleDriveProvider>
          </ThemeProvider>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
