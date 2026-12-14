import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AppShell from "./components/AppShell";
import { useAuth } from "./context/AuthContext";
import { Loading } from "./components/ui";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Cases from "./pages/Cases";
import CaseDetail from "./pages/CaseDetail";
import Notifications from "./pages/Notifications";
import Departments from "./pages/Departments";
import NotFound from "./pages/NotFound";
import { CheckIns, Help, MyStory, Privacy } from "./pages/student/StudentPages";
import { Crisis, Handoffs, Swarms } from "./pages/admin/AdminPages";

function Protected({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="flex min-h-[100svh] items-center justify-center">
        <Loading label="Checking your session…" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        element={
          <Protected>
            <AppShell />
          </Protected>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/cases" element={<Cases />} />
        <Route path="/cases/:caseId" element={<CaseDetail />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/departments" element={<Departments />} />
        {/* Student panel */}
        <Route path="/my-story" element={<MyStory />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/check-ins" element={<CheckIns />} />
        <Route path="/help" element={<Help />} />
        {/* Admin panel */}
        <Route path="/handoffs" element={<Handoffs />} />
        <Route path="/swarms" element={<Swarms />} />
        <Route path="/crisis" element={<Crisis />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
