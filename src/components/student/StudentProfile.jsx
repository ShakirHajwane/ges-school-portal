import React, { useEffect, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import {
  UserSquare2,
  Lock,
  GraduationCap,
  MapPin,
  Phone,
  Droplet,
  Ruler,
  Key,
  CheckCircle2,
  ShieldCheck,
  HeartPulse,
  Loader2,
} from "lucide-react";
import { db, auth } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { initials, formatClassName } from "../../lib/format";
import { PageHeader, StatusBadge, SkeletonCard, ModalShell } from "../ui";
import { ImageLightbox } from "../shared/UIBits";

const EMPTY_STUDENT_INFO = {
  parentPhone: "",
  address: "",
  bloodGroup: "",
  height: "",
  weight: "",
  emergencyContact: "",
  avatar: "",
};

export default function StudentProfile({ profile }) {
  const [data, setData] = useState(EMPTY_STUDENT_INFO);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Password Modal States
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);

  const { pushToast } = useNotifications();

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const snap = await getDoc(doc(db, "student_profiles", profile.uid));
        if (snap.exists()) {
          setData({ ...EMPTY_STUDENT_INFO, ...snap.data() });
        } else {
          setData(EMPTY_STUDENT_INFO);
        }
      } catch (err) {
        console.error("Error loading student profile:", err);
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [profile.uid]);

  const handleSaveInfo = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        parentPhone: data.parentPhone.trim(),
        address: data.address.trim(),
        bloodGroup: data.bloodGroup.trim(),
        height: data.height,
        weight: data.weight,
        emergencyContact: data.emergencyContact.trim(),
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, "student_profiles", profile.uid), payload, { merge: true });
      pushToast(
        "Profile Updated",
        "Your contact and personal details have been saved.",
        "success"
      );
    } catch (err) {
      console.error(err);
      pushToast("Save Failed", "Could not save details. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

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
      pushToast(
        "Password Updated",
        "Your account password has been changed securely.",
        "success"
      );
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

  if (loading) {
    return (
      <div className="space-y-6 pb-12">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in pb-16">
      <PageHeader
        title="Student Profile & Credentials"
        subtitle="Manage parent emergency contacts, medical details, and account password security."
        badge={
          <StatusBadge tone="indigo" dot>
            Enrolled Student
          </StatusBadge>
        }
      />

      {/* Profile Header Card */}
      <div className="surface-card p-6 md:p-8 space-y-6">
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 border-b border-slate-100 dark:border-slate-800 pb-6">
          <div className="shrink-0 flex flex-col items-center">
            <button
              type="button"
              onClick={() => data.avatar && setLightboxOpen(true)}
              className={`w-24 h-24 md:w-28 md:h-28 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center ${
                data.avatar ? "cursor-zoom-in" : "cursor-default"
              }`}
              aria-label={data.avatar ? "Zoom profile photo" : "Student avatar"}
            >
              {data.avatar ? (
                <img src={data.avatar} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <span className="font-semibold text-2xl text-indigo-600 dark:text-indigo-400">
                  {initials(profile.name) || <UserSquare2 size={36} />}
                </span>
              )}
            </button>

            <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <ShieldCheck size={12} className="text-indigo-500" /> Photo Managed by Teacher
            </span>
          </div>

          <div className="text-center md:text-left flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 mb-1.5">
              <h2 className="text-xl md:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight truncate">
                {profile.name}
              </h2>
              <StatusBadge tone="indigo">Enrolled Student</StatusBadge>
            </div>

            <p className="text-sm font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              {formatClassName(profile.classAssigned)} • Roll No. {profile.rollNo}
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center md:justify-start gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5 surface-subtle px-3 py-1.5 rounded-lg">
                <GraduationCap size={13} className="text-indigo-500" />
                G.R. No:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {data.grNo || profile.grNo || "Pending"}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 surface-subtle px-3 py-1.5 rounded-lg capitalize">
                Gender:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {data.gender || profile.gender || "—"}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 surface-subtle px-3 py-1.5 rounded-lg">
                DOB:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {data.dob ? new Date(data.dob).toLocaleDateString("en-GB") : "—"}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Editable Contact & Medical Details */}
        <form onSubmit={handleSaveInfo} className="space-y-5">
          <div className="surface-subtle rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
              <HeartPulse size={16} className="text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Contact &amp; Medical Details
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="sp-parent-phone" className="flex items-center gap-1.5 card-label mb-1.5">
                  <Phone size={12} className="text-indigo-500" /> Parent Phone Number
                </label>
                <input
                  id="sp-parent-phone"
                  type="tel"
                  value={data.parentPhone}
                  onChange={(e) => setData({ ...data, parentPhone: e.target.value })}
                  placeholder="e.g. +91 98765 43210"
                  className="control-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sp-emergency" className="flex items-center gap-1.5 card-label mb-1.5">
                  <Phone size={12} className="text-teal-500" /> Emergency Contact
                </label>
                <input
                  id="sp-emergency"
                  type="tel"
                  value={data.emergencyContact}
                  onChange={(e) => setData({ ...data, emergencyContact: e.target.value })}
                  placeholder="Alternate phone number"
                  className="control-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sp-blood" className="flex items-center gap-1.5 card-label mb-1.5">
                  <Droplet size={12} className="text-rose-500" /> Blood Group
                </label>
                <input
                  id="sp-blood"
                  type="text"
                  value={data.bloodGroup}
                  onChange={(e) => setData({ ...data, bloodGroup: e.target.value })}
                  placeholder="e.g. O+, B+, A-"
                  className="control-input uppercase"
                />
              </div>

              <div>
                <label htmlFor="sp-height" className="flex items-center gap-1.5 card-label mb-1.5">
                  <Ruler size={12} className="text-sky-500" /> Height (cm)
                </label>
                <input
                  id="sp-height"
                  type="number"
                  value={data.height}
                  onChange={(e) => setData({ ...data, height: e.target.value })}
                  placeholder="e.g. 135"
                  className="control-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sp-weight" className="flex items-center gap-1.5 card-label mb-1.5">
                  <Ruler size={12} className="text-amber-500" /> Weight (kg)
                </label>
                <input
                  id="sp-weight"
                  type="number"
                  value={data.weight}
                  onChange={(e) => setData({ ...data, weight: e.target.value })}
                  placeholder="e.g. 32"
                  className="control-input tabular-nums"
                />
              </div>

              <div className="sm:col-span-2 md:col-span-3">
                <label htmlFor="sp-address" className="flex items-center gap-1.5 card-label mb-1.5">
                  <MapPin size={12} className="text-indigo-500" /> Residential Address
                </label>
                <textarea
                  id="sp-address"
                  rows={3}
                  value={data.address}
                  onChange={(e) => setData({ ...data, address: e.target.value })}
                  placeholder="Enter complete residential address..."
                  className="control-input h-24 py-2.5 resize-none leading-relaxed"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary h-10 px-6 text-xs w-full sm:w-auto"
            >
              {saving ? (
                <>
                  Saving Details <Loader2 className="animate-spin" size={15} />
                </>
              ) : (
                <>
                  Save Student Information <CheckCircle2 size={15} />
                </>
              )}
            </button>
          </div>
        </form>
      </div>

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
              Update your personal portal login password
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
              form="student-password-form"
              disabled={changingPwd}
              className="btn-primary h-10 text-xs"
            >
              {changingPwd ? "Updating..." : <>Update Password <CheckCircle2 size={15} /></>}
            </button>
          </div>
        }
      >
        <form id="student-password-form" onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label htmlFor="sp-old-pwd" className="block card-label mb-1.5">
              Current Password
            </label>
            <input
              id="sp-old-pwd"
              type="password"
              placeholder="Enter current password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="control-input"
              required
            />
          </div>

          <div>
            <label htmlFor="sp-new-pwd" className="block card-label mb-1.5">
              New Password (min 8 chars)
            </label>
            <input
              id="sp-new-pwd"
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
            <label htmlFor="sp-confirm-pwd" className="block card-label mb-1.5">
              Confirm New Password
            </label>
            <input
              id="sp-confirm-pwd"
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

      <ImageLightbox
        src={data.avatar}
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
}
