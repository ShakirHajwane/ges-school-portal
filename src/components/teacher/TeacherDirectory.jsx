import React, { useEffect, useState } from "react";
import { collection, query, where, getDocs } from "firebase/firestore";
import { UserSquare2, Search, X, ChevronRight, ZoomIn } from "lucide-react";
import { db } from "../../firebase";
import StudentDetailView from "./StudentDetailView";
import { PageHeader, StatusBadge, EmptyState, SkeletonCard } from "../ui";
import { ImageLightbox } from "../shared/UIBits";
import { initials } from "../../lib/format";

export default function TeacherDirectory({ profile }) {
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);

  useEffect(() => {
    const load = async () => {
      // Query student_profiles instead of users to fetch the avatar and medical/address data
      const q = query(
        collection(db, "student_profiles"),
        where("classAssigned", "==", profile.classAssigned)
      );
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => ({ uid: d.id, ...d.data() }))
        .sort((a, b) => (a.rollNo || 0) - (b.rollNo || 0));
      setRoster(list);
      setLoading(false);
    };
    load();
  }, [profile.classAssigned]);

  if (selected) {
    return (
      <StudentDetailView
        student={selected}
        profile={profile}
        onBack={() => setSelected(null)}
      />
    );
  }

  const filtered = roster.filter(
    (s) =>
      s.name?.toLowerCase().includes(search.toLowerCase()) ||
      String(s.rollNo).includes(search)
  );

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Student Directory"
        subtitle="Select a student to inspect attendance metrics, edit profile details, or issue disciplinary notices."
        badge={
          <StatusBadge tone="indigo" dot>
            {profile.classAssigned || "Class"} • {roster.length} Students
          </StatusBadge>
        }
        actions={
          <div className="relative w-full sm:w-64">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or roll no..."
              aria-label="Search students by name or roll number"
              className="control-input pl-9 pr-8"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
        }
      />

      <div className="surface-card p-5 md:p-6">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <SkeletonCard key={i} lines={2} hasIcon={false} />
            ))}
          </div>
        ) : roster.length === 0 ? (
          <EmptyState
            icon={UserSquare2}
            title="No students enrolled yet"
            description="Once the admin creates student accounts for this class, they will appear here."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching students"
            description="Try clearing or adjusting your search query."
            action={
              <button
                type="button"
                onClick={() => setSearch("")}
                className="btn-secondary h-9 text-xs"
              >
                Clear Filter
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filtered.map((s) => (
              <div
                key={s.uid}
                className="surface-subtle rounded-xl p-4 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors flex flex-col items-center text-center group relative"
              >
                <div className="relative mb-3">
                  <button
                    type="button"
                    onClick={() =>
                      s.avatar ? setLightboxImage(s.avatar) : setSelected(s)
                    }
                    className={`w-14 h-14 bg-white dark:bg-slate-800 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 font-semibold overflow-hidden border border-slate-200 dark:border-slate-700 group-hover:border-indigo-300 dark:group-hover:border-indigo-700 transition-colors ${
                      s.avatar ? "cursor-zoom-in" : "cursor-pointer"
                    }`}
                    title={s.avatar ? `Zoom photo of ${s.name}` : `Open ${s.name}`}
                  >
                    {s.avatar ? (
                      <img
                        src={s.avatar}
                        alt={s.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      initials(s.name) || <UserSquare2 size={20} />
                    )}
                  </button>
                  {s.avatar && (
                    <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500">
                      <ZoomIn size={10} />
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelected(s)}
                  className="w-full flex flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg py-0.5"
                >
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 tabular-nums">
                    Roll {s.rollNo}
                  </span>
                  <span className="text-sm font-semibold mt-0.5 text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate w-full transition-colors">
                    {s.name}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 mt-1.5 opacity-80 group-hover:opacity-100">
                    Profile <ChevronRight size={12} />
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ImageLightbox
        src={lightboxImage}
        isOpen={!!lightboxImage}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
}
