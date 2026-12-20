import React, { useState, useEffect } from "react";
import { AlertTriangle, Clock, Edit3, LogOut } from "lucide-react";
import { useAuth } from "./contexts/AuthContext";
import { useNotifications } from "./contexts/NotificationContext";
import { ToastStack } from "./components/shared/UIBits";
import { StatusBadge } from "./components/ui";
import ThemeToggle from "./components/shared/ThemeToggle";
import LoginScreen from "./components/LoginScreen";
import DashboardLayout from "./components/DashboardLayout";
import PendingAlumniSetup from "./components/alumni/PendingAlumniSetup";

export default function App() {
  const { isAuthenticated, loading, firebaseUser, profile, logout } = useAuth();
  const { toasts, dismissToast } = useNotifications();
  const [editingPendingProfile, setEditingPendingProfile] = useState(false);

  // Two different blocked states based on registration status
  const isMissingProfile = !loading && firebaseUser && !profile;
  const isPendingApproval = !loading && firebaseUser && profile && profile.status === "pending";
  const needsAlumniOnboarding =
    isPendingApproval &&
    profile.role === "alumni" &&
    (!profile.profileCompleted || editingPendingProfile);

  useEffect(() => {
    if (!isPendingApproval) {
      setEditingPendingProfile(false);
    }
  }, [isPendingApproval]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans relative transition-colors duration-150">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print-section, .print-section * { visibility: visible; }
          .print-section { position: absolute; left: 0; top: 0; width: 100%; }
          .no-print { display: none !important; }
        }
      `}</style>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {loading ? (
        <BootScreen />
      ) : needsAlumniOnboarding ? (
        <PendingAlumniSetup
          profile={profile}
          onLogout={logout}
          isEditing={Boolean(profile?.profileCompleted)}
          onCancelEdit={() => setEditingPendingProfile(false)}
        />
      ) : isPendingApproval ? (
        <PendingApprovalScreen
          onLogout={logout}
          profile={profile}
          onEditProfile={profile?.role === "alumni" ? () => setEditingPendingProfile(true) : null}
        />
      ) : isMissingProfile ? (
        <AccountMissingScreen onLogout={logout} />
      ) : isAuthenticated ? (
        <DashboardLayout />
      ) : (
        <LoginScreen />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pending Approval Screen (For freshly registered Alumni/Staff)
// ---------------------------------------------------------------------------
function PendingApprovalScreen({ onLogout, profile, onEditProfile }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 relative">
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-[3px] border-t-gold-500 rounded-lg p-6 sm:p-8 shadow-ledger text-center animate-in fade-in zoom-in-95">
        <div className="w-12 h-12 mx-auto rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 ring-1 ring-inset ring-indigo-600/20 dark:ring-indigo-400/20 flex items-center justify-center mb-4">
          <Clock size={22} />
        </div>

        <StatusBadge tone="amber" dot className="mb-3">
          Pending Administrative Review
        </StatusBadge>

        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
          Account Under Review
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
          Hello <span className="font-medium text-slate-800 dark:text-slate-200">{profile?.name}</span>, your registration was received. An administrator must verify and approve your account before portal access is enabled.
        </p>

        <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row gap-2.5">
          {onEditProfile && (
            <button type="button" onClick={onEditProfile} className="btn-secondary flex-1 h-10">
              <Edit3 size={15} />
              {profile?.profileSkipped ? "Complete Profile" : "Edit Details"}
            </button>
          )}
          <button type="button" onClick={onLogout} className="btn-primary flex-1 h-10">
            <LogOut size={15} />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Account Missing Screen (For legacy accounts with missing db documents)
// ---------------------------------------------------------------------------
function AccountMissingScreen({ onLogout }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 relative">
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-[3px] border-t-gold-500 rounded-lg p-6 sm:p-8 shadow-ledger text-center animate-in fade-in zoom-in-95">
        <div className="w-12 h-12 mx-auto rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-1 ring-inset ring-amber-600/20 dark:ring-amber-400/20 flex items-center justify-center mb-4">
          <AlertTriangle size={22} />
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
          Account Setup Incomplete
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
          Your credentials succeeded, but no linked institutional profile was found. Please contact the school administration office to complete setup.
        </p>

        <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800">
          <button type="button" onClick={onLogout} className="btn-primary w-full h-10">
            <LogOut size={15} />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Boot / Loading Screen
// ---------------------------------------------------------------------------
function BootScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4">
      <div className="w-14 h-14 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-center p-2.5">
        <img src="/image_fb2539.png" alt="G.E.S." className="w-full h-full object-contain" />
      </div>
      <div className="flex items-center gap-1.5" aria-label="Loading portal">
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400 animate-pulse" />
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400 animate-pulse [animation-delay:150ms]" />
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400 animate-pulse [animation-delay:300ms]" />
      </div>
    </div>
  );
}
