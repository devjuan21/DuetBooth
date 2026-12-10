import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './components/ThemeProvider';
import { ToastProvider } from './components/ToastProvider';
import { HomePage } from './pages/HomePage';
import { CreateSessionPage } from './pages/CreateSessionPage';
import { SessionWaitingPage } from './pages/SessionWaitingPage';
import { JoinEntryPage } from './pages/JoinEntryPage';
import { JoinSessionPage } from './pages/JoinSessionPage';
import { MyPhotoboothsPage } from './pages/MyPhotoboothsPage';

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/create" element={<CreateSessionPage />} />
            <Route path="/session/:token" element={<SessionWaitingPage />} />
            <Route path="/join" element={<JoinEntryPage />} />
            <Route path="/join/:token" element={<JoinSessionPage />} />
            <Route path="/my-photobooths" element={<MyPhotoboothsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
