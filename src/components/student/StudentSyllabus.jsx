import React, { useState, useEffect } from "react";
import { collection, query, orderBy, onSnapshot } from "firebase/firestore";
import {
  Library,
  BookOpen,
  Search,
  ExternalLink,
  Download,
  GraduationCap,
  HardDrive,
  Loader2,
  Trash2,
  FileText,
  X,
} from "lucide-react";
import { db, CLASSES } from "../../firebase";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
  SkeletonCard,
} from "../ui";
import { formatDate, formatClassName } from "../../lib/format";
import { getSubjectsForClass, CROSS_CLASS_SUBJECTS } from "../../lib/timetableData";
import { useNotifications } from "../../contexts/NotificationContext";
import {
  saveBookOffline,
  getOfflineBook,
  deleteOfflineBook,
  getAllOfflineBookIds,
} from "../../lib/offlineStorage";

export default function StudentSyllabus({ profile }) {
  const isStudent = profile?.role === "student";
  const studentClass = profile?.classAssigned || "Class 1";

  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTitle, setSearchTitle] = useState("");

  // Teachers/Staff/Admins can toggle through all standards; Students stay locked to their class
  const [selectedClass, setSelectedClass] = useState(
    isStudent ? studentClass : "All Classes"
  );
  const [selectedSubject, setSelectedSubject] = useState("All Subjects");

  // In-App Offline IndexedDB Cache States
  const [offlineIds, setOfflineIds] = useState(new Set());
  const [downloadingId, setDownloadingId] = useState(null);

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
    const q = query(collection(db, "syllabus_materials"), orderBy("timestamp", "desc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMaterials(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("Error loading library materials:", err);
        setLoading(false);
      }
    );

    return unsub;
  }, []);

  useEffect(() => {
    getAllOfflineBookIds()
      .then((keys) => setOfflineIds(new Set(keys)))
      .catch((err) => console.warn("Offline IndexedDB unavailable:", err));
  }, []);

  const activeClassSubjects = isStudent
    ? getSubjectsForClass(studentClass)
    : selectedClass === "All Classes"
    ? CROSS_CLASS_SUBJECTS
    : getSubjectsForClass(selectedClass);

  useEffect(() => {
    if (selectedSubject !== "All Subjects" && !activeClassSubjects.includes(selectedSubject)) {
      setSelectedSubject("All Subjects");
    }
  }, [selectedClass, activeClassSubjects, selectedSubject]);

  const handleToggleOffline = async (mat) => {
    if (!mat.fileUrl) return;
    const isDownloaded = offlineIds.has(mat.id);

    if (isDownloaded) {
      try {
        await deleteOfflineBook(mat.id);
        setOfflineIds((prev) => {
          const next = new Set(prev);
          next.delete(mat.id);
          return next;
        });
        pushToast("Removed Offline", `Removed "${mat.title}" from device storage.`, "info");
      } catch (err) {
        console.error(err);
        pushToast("Error", "Could not remove local book copy.", "error");
      }
    } else {
      setDownloadingId(mat.id);
      try {
        await saveBookOffline(mat.id, mat.fileUrl);
        setOfflineIds((prev) => new Set(prev).add(mat.id));
        pushToast(
          "Saved Offline",
          `"${mat.title}" is now available offline without internet.`,
          "success"
        );
      } catch (err) {
        console.error("Offline save error:", err);
        pushToast(
          "Download Failed",
          "Ensure your connection is active and CORS is enabled on the storage bucket.",
          "error"
        );
      } finally {
        setDownloadingId(null);
      }
    }
  };

  // Open book (Offline-first: checks IndexedDB cache before network)
  const handleOpenBook = async (mat) => {
    try {
      const localBlob = await getOfflineBook(mat.id);
      if (localBlob) {
        const blobUrl = URL.createObjectURL(localBlob);
        window.open(blobUrl, "_blank");
        return;
      }
    } catch (err) {
      console.warn("Could not read local cache, streaming from server:", err);
    }
    window.open(mat.fileUrl, "_blank");
  };

  const filteredMaterials = materials.filter((item) => {
    if (isStudent) {
      if (item.targetAudience === "teacher") return false;
      if (item.class !== studentClass && item.class !== "All Classes") return false;
    }

    if (!isStudent && selectedClass !== "All Classes") {
      if (item.class !== selectedClass && item.class !== "All Classes") return false;
    }

    if (selectedSubject !== "All Subjects") {
      if ((item.subject || "").toLowerCase() !== selectedSubject.toLowerCase()) return false;
    }

    if (searchTitle.trim()) {
      const q = searchTitle.toLowerCase().trim();
      const matchTitle = (item.title || "").toLowerCase().includes(q);
      const matchSubject = (item.subject || "").toLowerCase().includes(q);
      if (!matchTitle && !matchSubject) return false;
    }

    return true;
  });

  return (
    <div className="space-y-6 animate-in fade-in pb-16">
      <PageHeader
        title={isStudent ? `${formatClassName(studentClass)} E-Library` : "Central School E-Library"}
        subtitle={
          isStudent
            ? `Official workbooks, curriculum guidebooks, and resources for ${studentClass}. Cache documents offline for seamless reading.`
            : "Browse and review official textbooks and educational guidebooks across Nursery through Class 10."
        }
        badge={
          <StatusBadge tone="sky" icon={Library} dot>
            Digital Library &amp; Offline Reading
          </StatusBadge>
        }
      />

      {/* KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Available Documents"
          value={filteredMaterials.length}
          loading={loading}
          icon={BookOpen}
          tone="indigo"
          meta="Matching active filters"
        />
        <StatCard
          label="Available Offline"
          value={offlineIds.size}
          icon={HardDrive}
          tone="sky"
          meta="Saved in device storage"
        />
        <StatCard
          label="Standard Scope"
          value={isStudent ? formatClassName(studentClass) : selectedClass}
          icon={GraduationCap}
          tone="emerald"
          meta={selectedSubject}
        />
      </div>

      {/* FILTER CONTROLS BAR */}
      <div className="surface-card p-4 md:p-5 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        {isStudent ? (
          <div className="px-3.5 h-10 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/60 rounded-lg flex items-center gap-2 text-indigo-700 dark:text-indigo-300 text-xs font-semibold shrink-0">
            <GraduationCap size={15} /> Standard: {studentClass}
          </div>
        ) : (
          <div className="sm:w-56 shrink-0">
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              aria-label="Filter by standard"
              className="control-input cursor-pointer"
            >
              <option value="All Classes" className="bg-white dark:bg-slate-900">
                All Standards (Nursery – 10)
              </option>
              {CLASSES.map((c) => (
                <option key={c} value={c} className="bg-white dark:bg-slate-900">
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="sm:w-56 shrink-0">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            aria-label="Filter by subject"
            className="control-input cursor-pointer"
          >
            <option value="All Subjects" className="bg-white dark:bg-slate-900">
              All Subjects
            </option>
            {activeClassSubjects.map((s) => (
              <option key={s} value={s} className="bg-white dark:bg-slate-900">
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchTitle}
            onChange={(e) => setSearchTitle(e.target.value)}
            placeholder="Search by book or lesson title..."
            aria-label="Search library documents"
            className="control-input pl-9 pr-8"
          />
          {searchTitle && (
            <button
              type="button"
              onClick={() => setSearchTitle("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* MATERIALS CARDS GRID */}
      <div className="surface-card p-5 md:p-6">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        ) : filteredMaterials.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No e-books found"
            description={
              isStudent
                ? `No books or workbooks have been uploaded for ${studentClass} yet.`
                : `No materials found for ${selectedClass} matching "${selectedSubject}".`
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMaterials.map((mat) => {
              const isPdf =
                mat.type === "file" || (mat.fileUrl && mat.fileUrl.toLowerCase().includes(".pdf"));
              const isCached = offlineIds.has(mat.id);
              const isDownloading = downloadingId === mat.id;

              return (
                <div
                  key={mat.id}
                  className={`rounded-xl border p-5 flex flex-col justify-between gap-4 transition-colors group ${
                    isCached
                      ? "bg-sky-50/40 dark:bg-sky-950/20 border-sky-200 dark:border-sky-800/70"
                      : "surface-subtle hover:border-indigo-300 dark:hover:border-indigo-700"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge tone="indigo">{mat.class}</StatusBadge>
                        <StatusBadge tone="slate">{mat.subject}</StatusBadge>
                        <StatusBadge
                          tone="slate"
                          icon={isPdf ? FileText : ExternalLink}
                        >
                          {isPdf ? "PDF" : "Link"}
                        </StatusBadge>
                      </div>

                      {isCached && (
                        <StatusBadge tone="sky" icon={HardDrive} dot>
                          Available Offline
                        </StatusBadge>
                      )}
                    </div>

                    <h4 className="font-semibold text-slate-900 dark:text-white text-base leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-2">
                      {mat.title}
                    </h4>

                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                      Target:{" "}
                      <span className="font-medium text-slate-700 dark:text-slate-300 capitalize">
                        {mat.targetAudience === "all"
                          ? "Students & Teachers"
                          : `${mat.targetAudience}s`}
                      </span>{" "}
                      • {formatSafeDate(mat.timestamp)}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenBook(mat)}
                      className="btn-primary h-9 flex-1 text-xs"
                    >
                      {isCached ? (
                        <>
                          Read Offline <HardDrive size={14} />
                        </>
                      ) : (
                        <>
                          Read Online <ExternalLink size={14} />
                        </>
                      )}
                    </button>

                    {isPdf && (
                      <button
                        type="button"
                        onClick={() => handleToggleOffline(mat)}
                        disabled={isDownloading}
                        className={`h-9 w-9 rounded-lg border transition-colors flex items-center justify-center shrink-0 ${
                          isCached
                            ? "bg-white dark:bg-slate-800 border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-300"
                        }`}
                        title={
                          isCached
                            ? "Remove from offline storage"
                            : "Save for offline reading"
                        }
                        aria-label={
                          isCached
                            ? `Remove ${mat.title} from offline storage`
                            : `Save ${mat.title} for offline reading`
                        }
                      >
                        {isDownloading ? (
                          <Loader2 size={15} className="animate-spin text-indigo-600 dark:text-indigo-400" />
                        ) : isCached ? (
                          <Trash2 size={15} />
                        ) : (
                          <Download size={15} />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
