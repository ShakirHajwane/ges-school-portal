import React, { useEffect, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import {
  Camera,
  UserSquare2,
  Loader2,
  Lock,
  GraduationCap,
  Briefcase,
  MapPin,
  Phone,
  Globe,
  Mail,
  Key,
  CheckCircle2,
  MessageSquareQuote,
} from "lucide-react";
import { db, auth } from "../../firebase";
import { uploadFile, validateImageFile, deleteFileFromStorage } from "../../lib/storage";
import { useNotifications } from "../../contexts/NotificationContext";
import { initials } from "../../lib/format";
import { PageHeader, StatusBadge, SkeletonCard, ModalShell } from "../ui";

const EMPTY_ALUMNI_DATA = {
  name: "",
  passingYear: "",
  degree: "",
  college: "",
  profession: "",
  company: "",
  city: "",
  phone: "",
  linkedin: "",
  bio: "",
  avatar: "",
};

export default function AlumniProfile({ profile }) {
  const [data, setData] = useState(EMPTY_ALUMNI_DATA);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState(null);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);

  const { pushToast } = useNotifications();

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const snap = await getDoc(doc(db, "alumni_profiles", profile.uid));
        if (snap.exists()) {
          setData({
            ...EMPTY_ALUMNI_DATA,
            ...snap.data(),
            name: profile.name || snap.data().name || "",
          });
        } else {
          setData({ ...EMPTY_ALUMNI_DATA, name: profile.name || "" });
        }
      } catch (err) {
        console.error("Error loading alumni profile:", err);
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [profile.uid, profile.name]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...data,
        name: data.name.trim() || profile.name,
        email: profile.email || "",
        role: "alumni",
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, "alumni_profiles", profile.uid), payload, { merge: true });
      await setDoc(doc(db, "users", profile.uid), { name: payload.name }, { merge: true });

      pushToast("Profile Updated", "Your alumni profile has been saved successfully.", "success");
    } catch (err) {
      console.error(err);
      pushToast("Save Failed", "Could not save profile changes.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const error = validateImageFile(file, 3);
    if (error) return pushToast("Image Rejected", error, "error");

    const oldAvatarUrl = data.avatar;

    try {
      setUploadPct(0);
      const url = await uploadFile(
        `avatars/${profile.uid}/${Date.now()}_${file.name}`,
        file,
        setUploadPct
      );
      setData((prev) => ({ ...prev, avatar: url }));

      await setDoc(doc(db, "alumni_profiles", profile.uid), { avatar: url }, { merge: true });
      await setDoc(doc(db, "users", profile.uid), { avatar: url }, { merge: true });

      if (oldAvatarUrl) {
        await deleteFileFromStorage(oldAvatarUrl);
      }

      pushToast("Photo Updated", "Your alumni profile picture has been updated.", "success");
    } catch {
      pushToast("Upload Failed", "Couldn't upload photo. Please try again.", "error");
    } finally {
      setUploadPct(null);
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
      pushToast("Password Updated", "Your password has been changed securely.", "success");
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
        title="Alumni Profile & Directory Identity"
        subtitle="Update your education credentials, career information, and portal security."
        badge={
          <StatusBadge tone="indigo" dot>
            Alumni Network
          </StatusBadge>
        }
      />

      {/* Profile Header & Form Card */}
      <div className="surface-card p-6 md:p-8 space-y-6">
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 border-b border-slate-100 dark:border-slate-800 pb-6">
          <div className="relative group shrink-0">
            <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center">
              {data.avatar ? (
                <img src={data.avatar} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <span className="font-semibold text-2xl text-indigo-600 dark:text-indigo-400">
                  {initials(data.name || profile.name) || <UserSquare2 size={36} />}
                </span>
              )}
              {uploadPct !== null && (
                <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center text-white flex-col gap-1">
                  <Loader2 className="animate-spin" size={20} />
                  <span className="text-[10px] font-semibold tabular-nums">{uploadPct}%</span>
                </div>
              )}
            </div>

            <label
              className="absolute -bottom-1.5 -right-1.5 p-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm cursor-pointer transition-colors border-2 border-white dark:border-slate-900 flex items-center justify-center"
              title="Upload profile picture"
            >
              <Camera size={14} />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageUpload}
                disabled={uploadPct !== null}
              />
            </label>
          </div>

          <div className="text-center md:text-left flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 mb-1.5">
              <h2 className="text-xl md:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight truncate">
                {data.name || profile.name}
              </h2>
              <StatusBadge tone="indigo">Alumni Network</StatusBadge>
            </div>

            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {data.profession
                ? `${data.profession} ${data.company ? `at ${data.company}` : ""}`
                : "GES Graduate & Alumnus"}
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center md:justify-start gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 surface-subtle px-3 py-1.5 rounded-lg">
                <Mail size={13} className="text-indigo-500" /> {profile.email}
              </span>
              {data.city && (
                <span className="inline-flex items-center gap-1.5 surface-subtle px-3 py-1.5 rounded-lg">
                  <MapPin size={13} className="text-amber-500" /> {data.city}
                </span>
              )}
              {data.passingYear && (
                <span className="inline-flex items-center gap-1.5 surface-subtle px-3 py-1.5 rounded-lg tabular-nums">
                  <GraduationCap size={13} className="text-emerald-500" /> Class of {data.passingYear}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Form Sections */}
        <form onSubmit={handleSaveProfile} className="space-y-5">
          {/* Section 1: Academic Background */}
          <div className="surface-subtle rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
              <GraduationCap size={16} className="text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Academic Background &amp; Batch
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="ap-name" className="block card-label mb-1.5">
                  Full Legal Name
                </label>
                <input
                  id="ap-name"
                  type="text"
                  value={data.name}
                  onChange={(e) => setData({ ...data, name: e.target.value })}
                  placeholder="e.g. Zaid Choughuley"
                  className="control-input"
                  required
                />
              </div>

              <div>
                <label htmlFor="ap-year" className="block card-label mb-1.5">
                  Passing Batch / Year
                </label>
                <input
                  id="ap-year"
                  type="text"
                  value={data.passingYear}
                  onChange={(e) => setData({ ...data, passingYear: e.target.value })}
                  placeholder="e.g. 2020"
                  className="control-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="ap-degree" className="block card-label mb-1.5">
                  Higher Degree / Stream
                </label>
                <input
                  id="ap-degree"
                  type="text"
                  value={data.degree}
                  onChange={(e) => setData({ ...data, degree: e.target.value })}
                  placeholder="e.g. B.E. Computer Science & AI/ML"
                  className="control-input"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="ap-college" className="block card-label mb-1.5">
                  College / University Attended
                </label>
                <input
                  id="ap-college"
                  type="text"
                  value={data.college}
                  onChange={(e) => setData({ ...data, college: e.target.value })}
                  placeholder="e.g. Gharda Institute of Technology / Mumbai University"
                  className="control-input"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Professional Details */}
          <div className="surface-subtle rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
              <Briefcase size={16} className="text-sky-600 dark:text-sky-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Career &amp; Current Occupation
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="ap-profession" className="block card-label mb-1.5">
                  Job Role / Profession
                </label>
                <input
                  id="ap-profession"
                  type="text"
                  value={data.profession}
                  onChange={(e) => setData({ ...data, profession: e.target.value })}
                  placeholder="e.g. Software Engineer, Student"
                  className="control-input"
                />
              </div>

              <div>
                <label htmlFor="ap-company" className="block card-label mb-1.5">
                  Company / Organization
                </label>
                <input
                  id="ap-company"
                  type="text"
                  value={data.company}
                  onChange={(e) => setData({ ...data, company: e.target.value })}
                  placeholder="e.g. TechCorp or College Name"
                  className="control-input"
                />
              </div>

              <div>
                <label htmlFor="ap-city" className="block card-label mb-1.5">
                  Current City / Base
                </label>
                <input
                  id="ap-city"
                  type="text"
                  value={data.city}
                  onChange={(e) => setData({ ...data, city: e.target.value })}
                  placeholder="e.g. Chiplun, Mumbai, Pune"
                  className="control-input"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Contact & Networking */}
          <div className="surface-subtle rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
              <Globe size={16} className="text-teal-600 dark:text-teal-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Networking &amp; Direct Channels
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ap-phone" className="flex items-center gap-1.5 card-label mb-1.5">
                  <Phone size={12} className="text-indigo-500" /> Phone Number
                </label>
                <input
                  id="ap-phone"
                  type="tel"
                  value={data.phone}
                  onChange={(e) => setData({ ...data, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="control-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="ap-linkedin" className="flex items-center gap-1.5 card-label mb-1.5">
                  <Globe size={12} className="text-sky-500" /> LinkedIn / Portfolio URL
                </label>
                <input
                  id="ap-linkedin"
                  type="url"
                  value={data.linkedin}
                  onChange={(e) => setData({ ...data, linkedin: e.target.value })}
                  placeholder="https://linkedin.com/in/username"
                  className="control-input"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="ap-bio" className="flex items-center gap-1.5 card-label mb-1.5">
                  <MessageSquareQuote size={12} className="text-indigo-500" /> Words of Advice / Bio for Juniors
                </label>
                <textarea
                  id="ap-bio"
                  rows={4}
                  value={data.bio}
                  onChange={(e) => setData({ ...data, bio: e.target.value })}
                  placeholder="Share a message, professional guidance, or memories from your days at G.E.S..."
                  className="control-input h-28 py-2.5 resize-none leading-relaxed"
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
                  Saving Changes <Loader2 className="animate-spin" size={15} />
                </>
              ) : (
                <>
                  Save Alumni Profile <CheckCircle2 size={15} />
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
              Manage your password and authentication credentials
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
              form="alumni-password-form"
              disabled={changingPwd}
              className="btn-primary h-10 text-xs"
            >
              {changingPwd ? "Updating..." : <>Update Password <CheckCircle2 size={15} /></>}
            </button>
          </div>
        }
      >
        <form id="alumni-password-form" onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label htmlFor="ap-old-pwd" className="block card-label mb-1.5">
              Current Password
            </label>
            <input
              id="ap-old-pwd"
              type="password"
              placeholder="Enter current password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="control-input"
              required
            />
          </div>

          <div>
            <label htmlFor="ap-new-pwd" className="block card-label mb-1.5">
              New Password (min 8 chars)
            </label>
            <input
              id="ap-new-pwd"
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
            <label htmlFor="ap-confirm-pwd" className="block card-label mb-1.5">
              Confirm New Password
            </label>
            <input
              id="ap-confirm-pwd"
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
