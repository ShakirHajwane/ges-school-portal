import React, { useEffect, useState } from "react";
import { collection, query, where, getDocs, addDoc, serverTimestamp, doc, setDoc } from "firebase/firestore";
import {
  ArrowLeft,
  UserSquare2,
  AlertOctagon,
  Phone,
  Droplet,
  MapPin,
  Ruler,
  Edit3,
  CheckCircle2,
  Calendar,
  ShieldCheck,
  HeartPulse,
  Camera,
  Loader2,
} from "lucide-react";
import { db, CLASSES } from "../../firebase";
import { CircularStat, ImageLightbox } from "../shared/UIBits";
import { StatusBadge, SkeletonBlock, ModalShell } from "../ui";
import { useNotifications } from "../../contexts/NotificationContext";
import { uploadFile, validateImageFile, deleteFileFromStorage } from "../../lib/storage";
import { formatClassName } from "../../lib/format";

export default function StudentDetailView({ student, profile, onBack }) {
  const [currentStudent, setCurrentStudent] = useState(student);
  const [stats, setStats] = useState({ total: 0, present: 0, loading: true });
  const [complaintText, setComplaintText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadPct, setUploadPct] = useState(null);

  // Edit Student Modal States
  const [isEditing, setIsEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editFormData, setEditFormData] = useState({
    name: "",
    classAssigned: "",
    rollNo: "",
    grNo: "",
    gender: "",
    dob: "",
    height: "",
    weight: "",
    bloodGroup: "",
    parentPhone: "",
    address: "",
  });

  const { pushToast } = useNotifications();

  useEffect(() => {
    setCurrentStudent(student);
  }, [student]);

  useEffect(() => {
    const fetchAttendance = async () => {
      const q = query(
        collection(db, "attendance_logs"),
        where("class", "==", profile.classAssigned)
      );
      const snap = await getDocs(q);
      let total = snap.docs.length;
      let present = 0;
      snap.forEach((d) => {
        if (d.data().present_students?.includes(Number(currentStudent.rollNo))) present++;
      });
      setStats({ total, present, loading: false });
    };
    fetchAttendance();
  }, [profile.classAssigned, currentStudent.rollNo]);

  // Teacher Avatar Upload & Auto-Cleanup of Previous Avatar
  const handleTeacherAvatarUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const error = validateImageFile(file, 3);
    if (error) return pushToast("Image Rejected", error, "error");

    const oldAvatarUrl = currentStudent.avatar;
    setUploadingAvatar(true);
    setUploadPct(0);

    try {
      const newUrl = await uploadFile(
        `avatars/${currentStudent.uid}/${Date.now()}_${file.name}`,
        file,
        setUploadPct
      );

      await setDoc(doc(db, "student_profiles", currentStudent.uid), { avatar: newUrl }, { merge: true });
      await setDoc(doc(db, "users", currentStudent.uid), { avatar: newUrl }, { merge: true });

      if (oldAvatarUrl) {
        await deleteFileFromStorage(oldAvatarUrl);
      }

      setCurrentStudent((prev) => ({ ...prev, avatar: newUrl }));
      pushToast("Avatar Updated", `Profile picture for ${currentStudent.name} updated.`, "success");
    } catch (err) {
      console.error(err);
      pushToast("Upload Failed", "Could not upload student picture.", "error");
    } finally {
      setUploadingAvatar(false);
      setUploadPct(null);
    }
  };

  const openEditModal = () => {
    setEditFormData({
      name: currentStudent.name || "",
      classAssigned: currentStudent.classAssigned || profile.classAssigned || CLASSES[0],
      rollNo: currentStudent.rollNo ?? "",
      grNo: currentStudent.grNo || "",
      gender: currentStudent.gender ? currentStudent.gender.toLowerCase() : "",
      dob: currentStudent.dob || "",
      height: currentStudent.height || "",
      weight: currentStudent.weight || "",
      bloodGroup: currentStudent.bloodGroup || "",
      parentPhone: currentStudent.parentPhone || "",
      address: currentStudent.address || "",
    });
    setIsEditing(true);
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    if (!editFormData.name.trim()) {
      return pushToast("Validation Error", "Student name cannot be empty.", "error");
    }

    setSavingEdit(true);
    try {
      const updatedPayload = {
        name: editFormData.name.trim(),
        classAssigned: editFormData.classAssigned,
        rollNo: Number(editFormData.rollNo),
        grNo: editFormData.grNo.trim(),
        gender: editFormData.gender ? editFormData.gender.toLowerCase() : "",
        dob: editFormData.dob,
        height: editFormData.height,
        weight: editFormData.weight,
        bloodGroup: editFormData.bloodGroup.trim(),
        parentPhone: editFormData.parentPhone.trim(),
        address: editFormData.address.trim(),
      };

      await setDoc(doc(db, "student_profiles", currentStudent.uid), updatedPayload, { merge: true });

      await setDoc(
        doc(db, "users", currentStudent.uid),
        {
          name: updatedPayload.name,
          classAssigned: updatedPayload.classAssigned,
          rollNo: updatedPayload.rollNo,
          grNo: updatedPayload.grNo,
          gender: updatedPayload.gender,
          dob: updatedPayload.dob,
        },
        { merge: true }
      );

      setCurrentStudent((prev) => ({
        ...prev,
        ...updatedPayload,
      }));

      pushToast("Profile Updated", `${updatedPayload.name}'s details have been saved.`, "success");
      setIsEditing(false);
    } catch (err) {
      console.error("Error saving student profile:", err);
      pushToast("Save Failed", "Could not save student changes.", "error");
    }
    setSavingEdit(false);
  };

  const issueNotice = async (e) => {
    e.preventDefault();
    if (!complaintText.trim()) return;
    setSubmitting(true);
    try {
      const targetClass = currentStudent.classAssigned || profile.classAssigned;
      await addDoc(collection(db, "complaints"), {
        studentUid: currentStudent.uid,
        studentName: currentStudent.name,
        class: targetClass,
        rollNo: currentStudent.rollNo,
        teacherName: profile.name,
        text: complaintText,
        status: "unread",
        issuedAt: serverTimestamp(),
      });

      pushToast("Notice Issued", "Disciplinary notice sent to the student's dashboard.", "success");
      setComplaintText("");
    } catch (err) {
      pushToast("Error", "Could not issue notice. Try again.", "error");
    }
    setSubmitting(false);
  };

  const percent = stats.total === 0 ? 100 : Math.round((stats.present / stats.total) * 100);

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      {/* Header Bar */}
      <div className="surface-card p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="btn-secondary h-9 px-2.5 shrink-0"
            aria-label="Go back to directory"
          >
            <ArrowLeft size={16} /> Back
          </button>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => currentStudent.avatar && setLightboxImage(currentStudent.avatar)}
              className={`w-16 h-16 sm:w-18 sm:h-18 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 rounded-xl flex items-center justify-center overflow-hidden border border-indigo-200 dark:border-indigo-800 ${
                currentStudent.avatar ? "cursor-zoom-in" : "cursor-default"
              }`}
              aria-label={currentStudent.avatar ? "Zoom student photo" : "Student avatar placeholder"}
            >
              {currentStudent.avatar ? (
                <img
                  src={currentStudent.avatar}
                  alt={currentStudent.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserSquare2 size={28} />
              )}
              {uploadingAvatar && (
                <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center text-white rounded-xl">
                  <Loader2 className="animate-spin" size={20} />
                </div>
              )}
            </button>

            <label
              className="absolute -bottom-1 -right-1 p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-sm cursor-pointer transition-colors flex items-center justify-center"
              title="Set / Change Student Profile Picture"
            >
              <Camera size={13} />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleTeacherAvatarUpload}
                disabled={uploadingAvatar}
              />
            </label>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <StatusBadge tone="indigo">
                {formatClassName(currentStudent.classAssigned || profile.classAssigned)}
              </StatusBadge>
              <StatusBadge tone="slate">
                <span className="tabular-nums">Roll No. {currentStudent.rollNo}</span>
              </StatusBadge>
              {uploadPct !== null && (
                <StatusBadge tone="sky">
                  <span className="tabular-nums">Uploading {uploadPct}%</span>
                </StatusBadge>
              )}
            </div>
            <h3 className="text-xl font-semibold text-slate-900 dark:text-white truncate">
              {currentStudent.name}
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={openEditModal}
          className="btn-primary h-10 text-xs shrink-0 self-start sm:self-auto"
        >
          <Edit3 size={15} /> Edit Student Details
        </button>
      </div>

      {/* Official & Personal Info Grid */}
      <div className="surface-card p-5 md:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <InfoItem
          icon={ShieldCheck}
          label="G.R. Number"
          value={<span className="tabular-nums">{currentStudent.grNo || "Not Assigned"}</span>}
        />
        <InfoItem
          icon={Calendar}
          label="Date of Birth"
          value={
            <span className="tabular-nums">
              {currentStudent.dob
                ? new Date(currentStudent.dob).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "Not Assigned"}
            </span>
          }
        />
        <InfoItem
          icon={UserSquare2}
          label="Gender"
          value={
            currentStudent.gender ? (
              <span className="capitalize">{currentStudent.gender}</span>
            ) : (
              "Not Assigned"
            )
          }
        />
        <InfoItem icon={Droplet} label="Blood Group" value={currentStudent.bloodGroup || "—"} />
        <InfoItem
          icon={Ruler}
          label="Height / Weight"
          value={
            <span className="tabular-nums">
              {currentStudent.height && currentStudent.weight
                ? `${currentStudent.height} cm / ${currentStudent.weight} kg`
                : currentStudent.height
                ? `${currentStudent.height} cm`
                : currentStudent.weight
                ? `${currentStudent.weight} kg`
                : "—"}
            </span>
          }
        />
        <InfoItem
          icon={Phone}
          label="Parent Contact"
          value={<span className="tabular-nums">{currentStudent.parentPhone || "—"}</span>}
        />
        <InfoItem
          icon={MapPin}
          label="Home Address"
          value={currentStudent.address || "—"}
          className="sm:col-span-2"
        />
      </div>

      {/* Attendance & Notice Form */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="surface-card p-6 flex flex-col items-center justify-center">
          {stats.loading ? (
            <SkeletonBlock className="w-32 h-32 rounded-full" />
          ) : (
            <CircularStat
              percent={percent}
              label="Attendance Rate"
              sublabel={`${stats.present} / ${stats.total} days logged present`}
            />
          )}
        </div>

        <div className="surface-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertOctagon size={18} className="text-rose-500" />
              Issue Disciplinary Notice
            </h4>
            <StatusBadge tone="rose">Ack Required</StatusBadge>
          </div>
          <form onSubmit={issueNotice} className="space-y-3.5">
            <textarea
              value={complaintText}
              onChange={(e) => setComplaintText(e.target.value)}
              placeholder="Describe the disciplinary issue or note for this student..."
              className="control-input h-32 py-2.5 resize-none"
              required
            />
            <button
              type="submit"
              disabled={submitting || !complaintText.trim()}
              className="w-full h-10 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {submitting ? "Issuing..." : "Issue Official Warning"}
            </button>
          </form>
        </div>
      </div>

      {/* Edit Student Full Details Modal */}
      <ModalShell
        open={isEditing}
        onClose={() => !savingEdit && setIsEditing(false)}
        maxWidth="lg"
        title="Edit Student Record"
        description="Update academic enrollment and personal medical records"
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
            <Edit3 size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              disabled={savingEdit}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-student-form"
              disabled={savingEdit}
              className="btn-primary h-10 text-xs"
            >
              {savingEdit ? "Saving Updates..." : <>Save Student Profile <CheckCircle2 size={15} /></>}
            </button>
          </div>
        }
      >
        <form id="edit-student-form" onSubmit={handleSaveStudent} className="space-y-5">
          {/* Academic Records */}
          <div className="space-y-3.5">
            <h4 className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck size={14} /> Academic Information
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="sdv-name" className="block card-label mb-1.5">
                  Full Student Name
                </label>
                <input
                  id="sdv-name"
                  type="text"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                  className="control-input"
                  required
                />
              </div>

              <div>
                <label htmlFor="sdv-class" className="block card-label mb-1.5">
                  Class Assigned
                </label>
                <select
                  id="sdv-class"
                  value={editFormData.classAssigned}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, classAssigned: e.target.value })
                  }
                  className="control-input cursor-pointer"
                >
                  {CLASSES.map((c) => (
                    <option key={c} value={c} className="bg-white dark:bg-slate-900">
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sdv-roll" className="block card-label mb-1.5">
                  Roll Number
                </label>
                <input
                  id="sdv-roll"
                  type="number"
                  value={editFormData.rollNo}
                  onChange={(e) => setEditFormData({ ...editFormData, rollNo: e.target.value })}
                  className="control-input tabular-nums"
                  min="1"
                  required
                />
              </div>

              <div>
                <label htmlFor="sdv-gr" className="block card-label mb-1.5">
                  G.R. Number
                </label>
                <input
                  id="sdv-gr"
                  type="text"
                  placeholder="e.g. 1859"
                  value={editFormData.grNo}
                  onChange={(e) => setEditFormData({ ...editFormData, grNo: e.target.value })}
                  className="control-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sdv-gender" className="block card-label mb-1.5">
                  Gender
                </label>
                <select
                  id="sdv-gender"
                  value={editFormData.gender}
                  onChange={(e) => setEditFormData({ ...editFormData, gender: e.target.value })}
                  className="control-input cursor-pointer capitalize"
                >
                  <option value="" className="bg-white dark:bg-slate-900">
                    Select Gender
                  </option>
                  <option value="male" className="bg-white dark:bg-slate-900">
                    Male
                  </option>
                  <option value="female" className="bg-white dark:bg-slate-900">
                    Female
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="sdv-dob" className="flex items-center gap-1.5 card-label mb-1.5">
                  <Calendar size={12} /> Date of Birth
                </label>
                <input
                  id="sdv-dob"
                  type="date"
                  value={editFormData.dob}
                  onChange={(e) => setEditFormData({ ...editFormData, dob: e.target.value })}
                  className="control-input tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Personal & Medical Data */}
          <div className="space-y-3.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <HeartPulse size={14} className="text-rose-500" /> Personal &amp; Medical Data
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label htmlFor="sdv-height" className="block card-label mb-1.5">
                  Height (cm)
                </label>
                <input
                  id="sdv-height"
                  type="number"
                  placeholder="e.g. 110"
                  value={editFormData.height}
                  onChange={(e) => setEditFormData({ ...editFormData, height: e.target.value })}
                  className="control-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sdv-weight" className="block card-label mb-1.5">
                  Weight (kg)
                </label>
                <input
                  id="sdv-weight"
                  type="number"
                  placeholder="e.g. 20"
                  value={editFormData.weight}
                  onChange={(e) => setEditFormData({ ...editFormData, weight: e.target.value })}
                  className="control-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sdv-blood" className="block card-label mb-1.5">
                  Blood Group
                </label>
                <input
                  id="sdv-blood"
                  type="text"
                  placeholder="e.g. B+"
                  value={editFormData.bloodGroup}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, bloodGroup: e.target.value })
                  }
                  className="control-input uppercase"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sdv-phone" className="flex items-center gap-1.5 card-label mb-1.5">
                <Phone size={12} /> Parent Mobile Number
              </label>
              <input
                id="sdv-phone"
                type="tel"
                placeholder="e.g. +91 98765 43210"
                value={editFormData.parentPhone}
                onChange={(e) => setEditFormData({ ...editFormData, parentPhone: e.target.value })}
                className="control-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="sdv-address" className="flex items-center gap-1.5 card-label mb-1.5">
                <MapPin size={12} /> Residential Address
              </label>
              <textarea
                id="sdv-address"
                rows={2}
                placeholder="Complete residential address"
                value={editFormData.address}
                onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                className="control-input h-20 py-2 resize-none"
              />
            </div>
          </div>
        </form>
      </ModalShell>

      <ImageLightbox
        src={lightboxImage}
        isOpen={!!lightboxImage}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
}

function InfoItem({ icon: Icon, label, value, className = "" }) {
  return (
    <div className={`surface-subtle rounded-lg p-3.5 flex items-start gap-3 ${className}`}>
      <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-400 dark:text-slate-500">
        <Icon size={16} />
      </div>
      <div className="min-w-0">
        <p className="card-label">{label}</p>
        <div className="font-semibold text-slate-900 dark:text-white mt-0.5 text-sm truncate">
          {value}
        </div>
      </div>
    </div>
  );
}
