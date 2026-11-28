import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { WELCOME_EVENT, WelcomeSplash, shouldShowWelcomeSplash } from "./components/WelcomeSplash";
import { useSession } from "./lib/session";
import { AccessRequestPage, NoAccessPage } from "./pages/AccessPages";
import {
  AdminActivityPage,
  AdminFeedbackPage,
  AdminTestMapPage,
  AdminUsersPage,
} from "./pages/AdminPages";
import { CallbackPage } from "./pages/CallbackPage";
import { LoginPage } from "./pages/LoginPage";
import { ReportViewerPage, ReportsPage } from "./pages/ReportsPage";
import { RunConfigPage } from "./pages/RunConfigPage";
import { RunDetailPage } from "./pages/RunDetailPage";
import { RunsPage } from "./pages/RunsPage";
import { ScenariosPage } from "./pages/ScenariosPage";
import { SchedulesPage } from "./pages/SchedulesPage";
import { ProfilePage, SettingsPage } from "./pages/SettingsProfile";
import { SummaryPage } from "./pages/SummaryPage";

export function App() {
  const { loading, user } = useSession();
  const [showSplash, setShowSplash] = useState(() => shouldShowWelcomeSplash());
  const [splashKey, setSplashKey] = useState(0);

  useEffect(() => {
    const onWelcome = () => {
      setSplashKey((k) => k + 1);
      setShowSplash(true);
    };
    window.addEventListener(WELCOME_EVENT, onWelcome);
    return () => window.removeEventListener(WELCOME_EVENT, onWelcome);
  }, []);

  return (
    <>
      {showSplash && (
        <WelcomeSplash
          key={splashKey}
          ready={!loading}
          userName={user?.name}
          onComplete={() => setShowSplash(false)}
        />
      )}
      <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/auth/callback" element={<CallbackPage />} />
      <Route path="/request-access" element={<AccessRequestPage />} />
      <Route path="/access-request" element={<AccessRequestPage />} />
      <Route path="/no-access" element={<NoAccessPage />} />
      <Route element={<Layout />}>
        <Route path="/summary" element={<SummaryPage />} />
        <Route path="/run-config" element={<RunConfigPage />} />
        <Route path="/runs" element={<RunsPage />} />
        <Route path="/runs/:projectId/:runId" element={<RunDetailPage />} />
        <Route path="/schedules" element={<SchedulesPage />} />
        <Route path="/scenarios" element={<ScenariosPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/reports/:projectId/:runId/:artifactId" element={<ReportViewerPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/admin/users" element={<AdminUsersPage />} />
        <Route path="/admin/test-map" element={<AdminTestMapPage />} />
        <Route path="/admin/activity" element={<AdminActivityPage />} />
        <Route path="/admin/feedback" element={<AdminFeedbackPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/summary" replace />} />
    </Routes>
    </>
  );
}
