import { Route, Routes } from 'react-router';
import AppLayout from './components/AppLayout.jsx';
import RequireAuth from './components/RequireAuth.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import PlaceholderPage from './pages/PlaceholderPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      {/* Everything below requires a signed-in user and shares the navigation shell. */}
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="my-tasks" element={<PlaceholderPage title="My tasks" session={4} />} />
        <Route path="tasks" element={<PlaceholderPage title="Tasks" session={4} />} />
        <Route path="projects" element={<PlaceholderPage title="Projects" session={2} />} />
        <Route path="alerts" element={<PlaceholderPage title="Alerts" session={5} />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
