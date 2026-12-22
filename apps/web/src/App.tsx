import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { GuestOnly, RequireAuth } from './components/RouteGuards';
import { HistoryPage } from './pages/HistoryPage';
import { LoginPage } from './pages/LoginPage';
import { MedicationDetailPage } from './pages/MedicationDetailPage';
import { EditMedicationPage, NewMedicationPage } from './pages/MedicationFormPages';
import { MedicationsPage } from './pages/MedicationsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RefillsPage } from './pages/RefillsPage';
import { RegisterPage } from './pages/RegisterPage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';

export const routes = [
  {
    element: <GuestOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, path: '/', element: <TodayPage /> },
          { path: '/medications', element: <MedicationsPage /> },
          { path: '/medications/new', element: <NewMedicationPage /> },
          { path: '/medications/:id', element: <MedicationDetailPage /> },
          { path: '/medications/:id/edit', element: <EditMedicationPage /> },
          { path: '/history', element: <HistoryPage /> },
          { path: '/refills', element: <RefillsPage /> },
          { path: '/settings', element: <SettingsPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
