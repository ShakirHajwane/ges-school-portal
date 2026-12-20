// C:\SchoolKEM\src\components\admin\AdminSyllabusManager.jsx
import React, { useState, useEffect, useId } from "react";
import {
  collection, addDoc, serverTimestamp, doc, getDoc, onSnapshot, query, orderBy, deleteDoc
} from "firebase/firestore";
import { ref, deleteObject } from "firebase/storage";
import {
  Library, Loader2, Link as LinkIcon, FileText, BookOpen, Users,
  GraduationCap, Trash2, ExternalLink, CheckCircle2, ChevronDown
} from "lucide-react";
import { db, storage, CLASSES } from "../../firebase";
import { uploadFile } from "../../lib/storage";
import { useNotifications } from "../../contexts/NotificationContext";
import { getSubjectsForClass, CROSS_CLASS_SUBJECTS } from "../../lib/timetableData";
import { formatDate } from "../../lib/format";
import { PageHeader, StatusBadge, EmptyState, SkeletonCard } from "../ui";
import { ConfirmDialog } from "../shared/UIBits";

export default function AdminSyllabusManager() {
  const baseId = useId();
  const [type, setType] = useState("file");
  const [file, setFile] = useState(null);
  const [urlLink, setUrlLink] = useState("");
  const [title, setTitle] = useState("");
  const [targetClass, setTargetClass] = useState("Class 1");
  const [subject, setSubject] = useState("");
  const [audience, setAudience] = useState("all");
  const [academicYear, setAcademicYear] = useState("2026-27");
  const [uploading, setUploading] = useState(false);
  const [materials, setMaterials] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { pushToast } = useNotifications();

  const formatSafeDate = (ts) => {
    if (!ts) return "Recently";
    try {
      const d = typeof ts?.toDate === "function" ? ts.toDate() : new Date(ts);
      if (isNaN(d.getTime())) return "Recently";
      return formatDate(d);
    } catch {
      return "Recently";
    }
  };

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const snap = await getDoc(doc(db, "school_config", "general"));
        if (snap.exists() && snap.data().academicYear) {
          setAcademicYear(snap.data().academicYear);
        }
      } catch (err) {
        console.error("Failed to load academic year:", err);
      }
    };
    fetchConfig();
  }, []);

  useEffect(() => {
    const q = query(collection(db, "syllabus_materials"), orderBy("timestamp", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      setMaterials(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoadingList(false);
    }, (err) => {
      console.error("Error loading syllabus materials:", err);
      setLoadingList(false);
    });

    return unsub;
  }, []);

  const availableSubjects = targetClass === "All Classes"
    ? ["General", ...CROSS_CLASS_SUBJECTS]
    : ["General", ...getSubjectsForClass(targetClass)];

  useEffect(() => {
    if (!availableSubjects.includes(subject)) {
      setSubject(availableSubjects[0] || "General");
    }
  }, [targetClass]);

  const handleClassChange = (newClass) => {
    setTargetClass(newClass);
    const newSubs = newClass === "All Classes"
      ? ["General", ...CROSS_CLASS_SUBJECTS]
      : ["General", ...getSubjectsForClass(newClass)];
    setSubject(newSubs[0] || "General");
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (type === "file" && !file) return pushToast("Missing file", "Please select a document.", "error");
    if (type === "link" && !urlLink.trim()) return pushToast("Missing URL", "Please enter a valid link.", "error");
    if (!title.trim()) return pushToast("Missing Title", "Please enter a material title.", "error");

    setUploading(true);
    try {
      let finalUrl = urlLink.trim();
      let storagePath = null;

      if (type === "file") {
        storagePath = `library/${Date.now()}_${file.name}`;
        finalUrl = await uploadFile(storagePath, file);
      }

      await addDoc(collection(db, "syllabus_materials"), {
        title: title.trim(),
        subject: subject || "General",
        class: targetClass,
        targetAudience: audience,
        academicYear,
        fileUrl: finalUrl,
        storagePath: storagePath,
        type: type,
        author: "Administration",
        timestamp: serverTimestamp()
      });

      pushToast("Success", `${title} added to Digital Library.`, "success");
      setFile(null);
      setUrlLink("");
      setTitle("");
    } catch (err) {
      console.error("Upload Error:", err);
      pushToast("Upload Failed", err.message || "Failed to upload material.", "error");
    } finally {
      setUploading(false);
    }
  };

  const confirmDeleteMaterial = async () => {
    const m = deleteTarget;
    setDeleteTarget(null);
    if (!m) return;
    try {
      if (m.storagePath) {
        try {
          const fileRef = ref(storage, m.storagePath);
          await deleteObject(fileRef);
        } catch (storageErr) {
          console.warn("Storage object already deleted or missing:", storageErr);
        }
      }

      await deleteDoc(doc(db, "syllabus_materials", m.id));
      pushToast("Removed", "E-Book and cloud storage file deleted.", "success");
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not delete material.", "error");
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Digital Resource & Syllabus Manager"
        subtitle={`Upload textbooks, curriculum guides, and external reference links (${academicYear}).`}
        badge={<StatusBadge tone="indigo" icon={Library}>{materials.length} Resources</StatusBadge>}
      />

      {/* Upload Resource Form */}
      <div className="surface-card p-5 sm:p-6">
        <div className="bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200/80 dark:border-slate-800 grid grid-cols-2 gap-1 max-w-md mb-6">
          <button
            type="button"
            onClick={() => setType("file")}
            className={`h-9 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
              type === "file"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <FileText size={15} /> Upload Document
          </button>
          <button
            type="button"
            onClick={() => setType("link")}
            className={`h-9 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
              type === "link"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <LinkIcon size={15} /> Web / Video Link
          </button>
        </div>

        <form onSubmit={handleUpload} className="space-y-4 max-w-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 surface-subtle p-4">
            <div>
              <label htmlFor={`${baseId}-class`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <GraduationCap size={14} className="text-indigo-500" /> Target Class Grade
              </label>
              <div className="relative">
                <select
                  id={`${baseId}-class`}
                  value={targetClass}
                  onChange={(e) => handleClassChange(e.target.value)}
                  className="control-input pr-8 appearance-none cursor-pointer"
                >
                  <option value="All Classes">All Classes (School-Wide)</option>
                  {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            </div>

            <div>
              <label htmlFor={`${baseId}-subject`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <BookOpen size={14} className="text-indigo-500" /> Subject
              </label>
              <div className="relative">
                <select
                  id={`${baseId}-subject`}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="control-input pr-8 appearance-none cursor-pointer"
                  required
                >
                  {availableSubjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor={`${baseId}-title`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Material Title / Book Name
            </label>
            <input
              id={`${baseId}-title`}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={type === "file" ? "e.g. Balbharati English Kumarbharati" : "e.g. Physics Virtual Lab"}
              className="control-input"
              required
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Audience Access
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "all", label: "Everyone", icon: Users },
                { id: "student", label: "Students Only", icon: GraduationCap },
                { id: "teacher", label: "Teachers Only", icon: BookOpen },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = audience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAudience(opt.id)}
                    className={`h-9 px-3 rounded-lg text-xs font-medium border transition-colors flex items-center justify-center gap-1.5 ${
                      active
                        ? "bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500 dark:border-indigo-500"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Icon size={14} /> {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {type === "file" ? (
            <div>
              <label htmlFor={`${baseId}-file`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Select Document (PDF, EPUB, Word)
              </label>
              <input
                id={`${baseId}-file`}
                type="file"
                onChange={(e) => setFile(e.target.files[0])}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 file:mr-3 file:h-8 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-indigo-50 dark:file:bg-indigo-500/15 file:text-indigo-700 dark:file:text-indigo-300 hover:file:bg-indigo-100 cursor-pointer"
                required
              />
            </div>
          ) : (
            <div>
              <label htmlFor={`${baseId}-url`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Web Address / Video URL
              </label>
              <input
                id={`${baseId}-url`}
                type="url"
                value={urlLink}
                onChange={(e) => setUrlLink(e.target.value)}
                placeholder="https://..."
                className="control-input"
                required
              />
            </div>
          )}

          <button type="submit" disabled={uploading} className="btn-primary h-10 px-5">
            {uploading ? (
              <>
                <Loader2 className="animate-spin" size={16} /> Uploading Material...
              </>
            ) : (
              <>
                Publish to Library <CheckCircle2 size={16} />
              </>
            )}
          </button>
        </form>
      </div>

      {/* Published Materials Grid */}
      <div className="surface-card p-5 sm:p-6 space-y-5">
        <div className="flex justify-between items-center border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Published E-Library Materials</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Live books, documents, and web references</p>
          </div>
          <StatusBadge tone="slate">{materials.length} Total</StatusBadge>
        </div>

        {loadingList ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} lines={2} />)}
          </div>
        ) : materials.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No materials uploaded yet"
            description="Use the form above to upload textbooks or learning guides."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {materials.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap mb-2">
                    <StatusBadge tone="indigo">{m.class}</StatusBadge>
                    <StatusBadge tone="slate">{m.subject}</StatusBadge>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                    {m.title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                    Target:{" "}
                    <span className="font-medium text-slate-700 dark:text-slate-300 capitalize">
                      {m.targetAudience === "all" ? "Everyone" : `${m.targetAudience}s`}
                    </span>{" "}
                    &bull; {formatSafeDate(m.timestamp)}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                  <a
                    href={m.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-600 dark:text-indigo-400 hover:underline text-xs font-medium inline-flex items-center gap-1"
                  >
                    Open Resource <ExternalLink size={13} />
                  </a>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(m)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    title="Delete Resource"
                    aria-label={`Delete ${m.title}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete E-Library resource?"
        description={deleteTarget ? `Permanently remove "${deleteTarget.title}" and delete its stored file?` : ""}
        confirmLabel="Delete"
        tone="rose"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteMaterial}
      />
    </div>
  );
}
