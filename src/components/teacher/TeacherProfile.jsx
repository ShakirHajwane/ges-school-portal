import React, { useState } from "react";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import {
  UserSquare2,
  Lock,
  Key,
  CheckCircle2,
  BookOpen,
  Briefcase,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { auth } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { initials } from "../../lib/format";
import { PageHeader, StatusBadge, EmptyState, ModalShell } from "../ui";

export default function TeacherProfile({ profile }) {
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);

  const { pushToast } = useNotifications();

  const teachingAssignments = Array.isArray(profile?.teachingAssignments)
    ? profile.teachingAssignments
    : [];

  const isNonTeaching = profile?.role === "non_teaching";
  const isClassTeacher =
    !isNonTeaching && profile?.classAssigned && profile.classAssigned !== "None";

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      return pushToast("Mismatch", "New passwords do not match.", "error");
    }
    if (newPassword.length < 8) {
      return pushToast("Too Short", "Password must be at least 8 characters.", "error");
    }

    setChangingPwd(true);
    try {
      const authEmail = auth.currentUser?.email || profile.email;
      const cred = EmailAuthProvider.credential(authEmail, oldPassword);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await updatePassword(auth.currentUser, newPassword);
      pushToast("Success", "Password updated successfully.", "success");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordModal(false);
    } catch (err) {
      pushToast("Authentication Failed", "Incorrect current password.", "error");
    } finally {
      setChangingPwd(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-16">
      <PageHeader
        title="Staff Profile & Security"
        subtitle="Review your institutional role, teaching load allocations, and credential settings."
        badge={
          <StatusBadge tone="indigo" dot>
            {isNonTeaching ? "Operations Staff" : "Teaching Faculty"}
          </StatusBadge>
        }
      />

      {/* Profile Header Card */}
      <div className="surface-card p-6 md:p-8">
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
          <div className="w-20 h-20 md:w-24 md:h-24 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl font-semibold shrink-0">
            {initials(profile.name) || <UserSquare2 size={32} />}
          </div>

          <div className="text-center md:text-left flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 mb-1.5">
              <h2 className="text-xl md:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight truncate">
                {profile.name}
              </h2>
              <StatusBadge tone="indigo">
                {isNonTeaching ? "Operations Staff" : "Teaching Faculty"}
              </StatusBadge>
            </div>

            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {isNonTeaching
                ? "Campus Operations & Facility Management"
                : isClassTeacher
                ? `Homeroom In-Charge • ${profile.classAssigned}`
                : "Roaming Subject Specialist"}
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center md:justify-start gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 surface-subtle px-3 py-1.5 rounded-lg">
                <Mail size={13} className="text-indigo-500" /> {profile.email}
              </span>
              <span className="inline-flex items-center gap-1.5 surface-subtle px-3 py-1.5 rounded-lg">
                <ShieldCheck size={13} className="text-emerald-500" />
                {isNonTeaching ? "Verified GES Operations" : "Verified GES Faculty"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Official Teaching Allocations Card (Teaching Staff Only) */}
      {!isNonTeaching && (
        <div className="surface-card p-6 md:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="text-indigo-600 dark:text-indigo-400" size={18} />
                Teaching Load &amp; Subject Allocations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Authorized academic schedule assigned by the school administration
              </p>
            </div>
            <StatusBadge tone="indigo">
              <span className="tabular-nums">
                {teachingAssignments.length} Teaching Load
                {teachingAssignments.length === 1 ? "" : "s"}
              </span>
            </StatusBadge>
          </div>

          {teachingAssignments.length === 0 ? (
            <EmptyState
              compact
              icon={Briefcase}
              title="No subject allocations registered"
              description="Contact the administrator to map your subjects and assigned standards."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {teachingAssignments.map((alloc, idx) => (
                <div
                  key={alloc.id || idx}
                  className="surface-subtle p-4 rounded-xl flex flex-col justify-between gap-3"
                >
                  <div>
                    <StatusBadge tone="indigo">{alloc.class}</StatusBadge>
                    <h4 className="font-semibold text-slate-900 dark:text-white text-base mt-2">
                      {alloc.subject}
                    </h4>
                  </div>
                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Curriculum Active</span>
                    <span className="font-medium text-indigo-600 dark:text-indigo-400">
                      Class Load
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Account Security Card */}
      <div className="surface-card p-6 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-100 dark:border-slate-700">
            <Lock size={20} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Account Security
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage your staff password and authentication credentials
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowPasswordModal(true)}
          className="btn-secondary h-10 text-xs shrink-0"
        >
          <Key size={14} /> Change Password
        </button>
      </div>

      {/* Change Password Modal */}
      <ModalShell
        open={showPasswordModal}
        onClose={() => !changingPwd && setShowPasswordModal(false)}
        maxWidth="sm"
        title="Change Password"
        description="Verify your current password to set a new one."
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Key size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowPasswordModal(false)}
              disabled={changingPwd}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="teacher-password-form"
              disabled={changingPwd}
              className="btn-primary h-10 text-xs"
            >
              {changingPwd ? "Updating..." : <>Update Password <CheckCircle2 size={15} /></>}
            </button>
          </div>
        }
      >
        <form id="teacher-password-form" onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label htmlFor="teacher-old-pwd" className="block card-label mb-1.5">
              Current Password
            </label>
            <input
              id="teacher-old-pwd"
              type="password"
              placeholder="Enter current password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="control-input"
              required
            />
          </div>

          <div>
            <label htmlFor="teacher-new-pwd" className="block card-label mb-1.5">
              New Password (min 8 chars)
            </label>
            <input
              id="teacher-new-pwd"
              type="password"
              placeholder="••••••••"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              className="control-input"
              required
            />
          </div>

          <div>
            <label htmlFor="teacher-confirm-pwd" className="block card-label mb-1.5">
              Confirm New Password
            </label>
            <input
              id="teacher-confirm-pwd"
              type="password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              className="control-input"
              required
            />
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
