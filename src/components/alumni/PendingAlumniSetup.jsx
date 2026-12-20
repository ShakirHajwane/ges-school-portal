import React, { useEffect, useId, useState } from "react";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import {
  GraduationCap, Camera, Loader2, CheckCircle2,
  LogOut, ShieldCheck, Calendar, Phone, MapPin,
  Briefcase, Building, Globe, MessageSquareQuote, User
} from "lucide-react";
import { db } from "../../firebase";
import { uploadFile, validateImageFile, deleteFileFromStorage } from "../../lib/storage";
import { useNotifications } from "../../contexts/NotificationContext";
import { initials } from "../../lib/format";
import { SkeletonCard } from "../ui";
import ThemeToggle from "../shared/ThemeToggle";

export default function PendingAlumniSetup({ profile, onLogout, isEditing = false, onCancelEdit }) {
  const { pushToast } = useNotifications();
  const baseId = useId();
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadPct, setUploadPct] = useState(null);

  const [form, setForm] = useState({
    name: profile?.name || "",
    passingYear: "",
    dob: "",
    phone: "",
    city: "",
    profession: "",
    company: "",
    college: "",
    degree: "",
    linkedin: "",
    bio: "",
    avatar: profile?.avatar || "",
  });

  useEffect(() => {
    let active = true;
    const loadExisting = async () => {
      if (!profile?.uid) {
        setLoadingInitial(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, "alumni_profiles", profile.uid));
        if (snap.exists() && active) {
          const d = snap.data();
          setForm((prev) => ({
            ...prev,
            name: d.name || profile.name || "",
            passingYear: d.passingYear || "",
            dob: d.dob || "",
            phone: d.phone || "",
            city: d.city || "",
            profession: d.profession || "",
            company: d.company || "",
            college: d.college || "",
            degree: d.degree || "",
            linkedin: d.linkedin || "",
            bio: d.bio || "",
            avatar: d.avatar || profile.avatar || "",
          }));
        }
      } catch (err) {
        console.warn("Could not load existing alumni draft:", err?.message);
      } finally {
        if (active) setLoadingInitial(false);
      }
    };
    loadExisting();
    return () => {
      active = false;
    };
  }, [profile?.uid, profile?.name, profile?.avatar]);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file, 3);
    if (err) return pushToast("Image Rejected", err, "error");

    const oldAvatar = form.avatar;
    try {
      setUploadPct(0);
      const url = await uploadFile(`avatars/${profile.uid}/${Date.now()}_${file.name}`, file, setUploadPct);
      setForm((prev) => ({ ...prev, avatar: url }));
      await setDoc(doc(db, "alumni_profiles", profile.uid), { avatar: url }, { merge: true });
      await updateDoc(doc(db, "users", profile.uid), { avatar: url });
      if (oldAvatar && oldAvatar !== url) {
        await deleteFileFromStorage(oldAvatar);
      }
      pushToast("Photo Uploaded", "Profile photo added to your alumni record.", "success");
    } catch {
      pushToast("Upload Failed", "Could not upload photo. Please try again.", "error");
    } finally {
      setUploadPct(null);
    }
  };

  const handleSaveAndSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const cleanName = form.name.trim() || profile.name || "Alumni Member";
      const profilePayload = {
        name: cleanName,
        email: profile.email || "",
        role: "alumni",
        passingYear: form.passingYear.trim(),
        dob: form.dob,
        phone: form.phone.trim(),
        city: form.city.trim(),
        profession: form.profession.trim(),
        company: form.company.trim(),
        college: form.college.trim(),
        degree: form.degree.trim(),
        linkedin: form.linkedin.trim(),
        bio: form.bio.trim(),
        avatar: form.avatar || "",
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, "alumni_profiles", profile.uid), profilePayload, { merge: true });
      await updateDoc(doc(db, "users", profile.uid), {
        name: cleanName,
        profileCompleted: true,
        profileSkipped: false,
        profileSubmittedAt: serverTimestamp(),
        ...(form.avatar ? { avatar: form.avatar } : {}),
      });

      pushToast("Profile Submitted", "Your details are now ready for administrative review.", "success");
      if (isEditing && onCancelEdit) onCancelEdit();
    } catch (err) {
      console.error("Failed to save pending alumni profile:", err);
      pushToast("Save Failed", "Could not submit your profile details. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
    if (isEditing && onCancelEdit) {
      onCancelEdit();
      return;
    }
    setSubmitting(true);
    try {
      await updateDoc(doc(db, "users", profile.uid), {
        profileCompleted: true,
        profileSkipped: true,
      });
    } catch (err) {
      console.error("Skip error:", err);
      pushToast("Error", "Could not update status. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative z-10 py-6 sm:py-10 px-4 sm:px-6 flex items-center justify-center animate-in fade-in">
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Top Banner */}
        <div className="bg-slate-900 dark:bg-slate-950 p-6 sm:p-8 text-white relative overflow-hidden border-b border-slate-800">
          <div className="absolute inset-0 bg-[radial-gradient(rgba(129,140,248,0.14)_1px,transparent_1px)] [background-size:20px_20px] pointer-events-none" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-xl bg-slate-800 border border-white/15 flex items-center justify-center overflow-hidden font-semibold text-lg text-white">
                  {form.avatar ? (
                    <img src={form.avatar} alt={form.name || profile?.name} className="w-full h-full object-cover" />
                  ) : (
                    initials(form.name || profile?.name) || <GraduationCap size={26} />
                  )}
                  {uploadPct !== null && (
                    <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center gap-1">
                      <Loader2 size={16} className="animate-spin text-white" />
                      <span className="text-[10px] font-medium tabular-nums">{Math.round(uploadPct)}%</span>
                    </div>
                  )}
                </div>
                <label
                  htmlFor={`${baseId}-avatar`}
                  className="absolute -bottom-1.5 -right-1.5 w-7 h-7 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg border-2 border-slate-900 cursor-pointer flex items-center justify-center shadow-xs transition-colors"
                  title="Upload profile photo"
                  aria-label="Upload profile photo"
                >
                  <Camera size={13} />
                  <input
                    id={`${baseId}-avatar`}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={handleImageUpload}
                    disabled={uploadPct !== null || submitting}
                  />
                </label>
              </div>

              <div className="min-w-0">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-500/20 text-indigo-100 ring-1 ring-inset ring-indigo-400/35 mb-2">
                  Step 2 of Registration (Optional)
                </span>
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight font-display">
                  {isEditing ? "Update Verification Details" : "Complete Your Alumni Profile"}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-md">
                  Add your batch and school details below to help G.E.S. verify you against school records faster.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
              <button
                type="button"
                onClick={handleSkip}
                disabled={submitting}
                className="h-9 px-3.5 bg-white/10 hover:bg-white/15 text-white border border-white/15 rounded-lg text-xs font-medium transition-colors"
              >
                {isEditing ? "Cancel" : "Skip for Now"}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="h-9 w-9 bg-white/10 hover:bg-rose-500/30 text-white/80 hover:text-white border border-white/15 rounded-lg flex items-center justify-center transition-colors"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Form Body */}
        {loadingInitial ? (
          <div className="p-6 sm:p-8 space-y-5">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={4} />
          </div>
        ) : (
          <form onSubmit={handleSaveAndSubmit} className="p-6 sm:p-8 space-y-6">
            {/* Section 1: School Record Cross-Verification */}
            <section className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 ring-1 ring-inset ring-indigo-600/20 dark:ring-indigo-400/20 flex items-center justify-center shrink-0">
                  <ShieldCheck size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    School Record Verification
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Shown to the administrator to match you against school records
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${baseId}-name`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <User size={13} className="text-slate-400" /> Full Legal Name
                  </label>
                  <input
                    id={`${baseId}-name`}
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Name as per school record"
                    className="control-input"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-batch`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <GraduationCap size={13} className="text-slate-400" /> Passing Batch / Year
                  </label>
                  <input
                    id={`${baseId}-batch`}
                    type="text"
                    inputMode="numeric"
                    value={form.passingYear}
                    onChange={(e) => setForm({ ...form, passingYear: e.target.value })}
                    placeholder="e.g. 2020"
                    className="control-input tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-dob`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <Calendar size={13} className="text-slate-400" /> Date of Birth
                  </label>
                  <input
                    id={`${baseId}-dob`}
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="control-input"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-phone`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <Phone size={13} className="text-slate-400" /> Contact Phone
                  </label>
                  <input
                    id={`${baseId}-phone`}
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="control-input"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Alumni Profile Details (Optional) */}
            <section className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-3">
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 ring-1 ring-inset ring-slate-200 dark:ring-slate-700 flex items-center justify-center shrink-0">
                  <Briefcase size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Current Education &amp; Career (Optional)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pre-fills your Alumni Directory card once your account is approved
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${baseId}-city`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <MapPin size={13} className="text-slate-400" /> Current City
                  </label>
                  <input
                    id={`${baseId}-city`}
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="e.g. Chiplun, Pune, Mumbai"
                    className="control-input"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-prof`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <Briefcase size={13} className="text-slate-400" /> Current Role / Profession
                  </label>
                  <input
                    id={`${baseId}-prof`}
                    type="text"
                    value={form.profession}
                    onChange={(e) => setForm({ ...form, profession: e.target.value })}
                    placeholder="e.g. Software Engineer, Student"
                    className="control-input"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-college`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <GraduationCap size={13} className="text-slate-400" /> College / University
                  </label>
                  <input
                    id={`${baseId}-college`}
                    type="text"
                    value={form.college}
                    onChange={(e) => setForm({ ...form, college: e.target.value })}
                    placeholder="College or university name"
                    className="control-input"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-company`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <Building size={13} className="text-slate-400" /> Company / Organization
                  </label>
                  <input
                    id={`${baseId}-company`}
                    type="text"
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    placeholder="Current employer (if working)"
                    className="control-input"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor={`${baseId}-degree`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <GraduationCap size={13} className="text-slate-400" /> Higher Degree / Stream
                  </label>
                  <input
                    id={`${baseId}-degree`}
                    type="text"
                    value={form.degree}
                    onChange={(e) => setForm({ ...form, degree: e.target.value })}
                    placeholder="e.g. B.E. Computer Engineering"
                    className="control-input"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor={`${baseId}-linkedin`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <Globe size={13} className="text-slate-400" /> LinkedIn / Portfolio (Optional)
                  </label>
                  <input
                    id={`${baseId}-linkedin`}
                    type="url"
                    value={form.linkedin}
                    onChange={(e) => setForm({ ...form, linkedin: e.target.value })}
                    placeholder="https://linkedin.com/in/username"
                    className="control-input"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor={`${baseId}-bio`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <MessageSquareQuote size={13} className="text-slate-400" /> Bio or Advice for Juniors (Optional)
                  </label>
                  <textarea
                    id={`${baseId}-bio`}
                    rows={3}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    placeholder="Share a quick note about your time at G.E.S..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:border-indigo-500 leading-relaxed transition-colors"
                  />
                </div>
              </div>
            </section>

            {/* Footer Actions */}
            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={handleSkip}
                disabled={submitting}
                className="btn-secondary sm:flex-1 h-10"
              >
                {isEditing ? "Back to Status Page" : "Skip & View Pending Status"}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary sm:flex-[2] h-10"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Saving Profile...
                  </>
                ) : (
                  <>
                    Complete Profile &amp; Submit for Review
                    <CheckCircle2 size={16} />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
