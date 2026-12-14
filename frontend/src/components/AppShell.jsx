import { useAuth } from "../context/AuthContext";
import { AdminShell, StudentShell } from "./shells";
import { ShaderBackground } from "./ui/poba-shade";

/**
 * Picks the layout for the signed-in role. Students get a top-bar shell with
 * bottom tabs; everyone else (case owner, referrer, support team) gets the
 * sidebar admin shell. Routes and pages are shared underneath.
 */
export default function AppShell() {
  const { isStudent } = useAuth();
  return (
    <div className="onestory-light onestory-workspace font-sans text-ink">
      <div className="workspace-backdrop" aria-hidden="true">
        <ShaderBackground />
      </div>
      {isStudent ? <StudentShell /> : <AdminShell />}
    </div>
  );
}
