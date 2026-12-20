import React, { useEffect, useState } from "react";
import { collection, query, getDocs, doc, getDoc, where, onSnapshot } from "firebase/firestore";
import {
  UserSquare2, Search, Filter, Users, GraduationCap,
  Mail, Phone, Globe, ExternalLink, ChevronDown, ArrowRight
} from "lucide-react";
import { db, CLASSES } from "../../firebase";
import StudentDetailView from "../teacher/StudentDetailView";
import { ImageLightbox } from "../shared/UIBits";
import { PageHeader, StatusBadge, EmptyState, SkeletonCard, ModalShell } from "../ui";
import { initials } from "../../lib/format";

export default function AdminDirectory({ profile }) {
  const [activeDirectory, setActiveDirectory] = useState("students"); // "students" | "alumni"

  // Student Directory States
  const [studentRoster, setStudentRoster] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [searchStudent, setSearchStudent] = useState("");
  const [classFilter, setClassFilter] = useState("All Classes");
  const [selectedStudent, setSelectedStudent] = useState(null);

  // Alumni Directory States
  const [alumniRoster, setAlumniRoster] = useState([]);
  const [loadingAlumni, setLoadingAlumni] = useState(true);
  const [searchAlumni, setSearchAlumni] = useState("");
  const [selectedAlumni, setSelectedAlumni] = useState(null);
  const [loadingAlumniModal, setLoadingAlumniModal] = useState(false);

  const [lightboxImage, setLightboxImage] = useState(null);

  const sanitizeField = (val) => {
    if (!val) return "";
    const clean = String(val).trim();
    if (clean === "-" || clean.toLowerCase() === "n/a" || clean.toLowerCase() === "none" || clean.toLowerCase() === "nil") {
      return "";
    }
    return clean;
  };

  const formatOccupationSubtitle = (alumnus) => {
    const prof = sanitizeField(alumnus.profession);
    const comp = sanitizeField(alumnus.company);
    const clg = sanitizeField(alumnus.college);
    const deg = sanitizeField(alumnus.degree);

    if (prof.toLowerCase() === "student" || prof.toLowerCase().includes("student")) {
      if (clg) return `Student at ${clg}`;
      if (deg) return `${deg} Student`;
      if (comp) return `Student at ${comp}`;
      return "Student";
    }
    if (prof) {
      if (comp) return `${prof} at ${comp}`;
      if (clg) return `${prof} (${clg})`;
      return prof;
    }
    if (comp) return `Working at ${comp}`;
    if (clg) return `Studying at ${clg}`;
    if (deg) return `${deg} Graduate`;
    if (alumnus.passingYear) return `Class of ${alumnus.passingYear}`;
    return "GES Alumnus";
  };

  useEffect(() => {
    const loadStudentDirectory = async () => {
      try {
        const q = query(collection(db, "student_profiles"));
        const snap = await getDocs(q);
        const list = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));

        list.sort((a, b) => {
          if (a.classAssigned === b.classAssigned) {
            return (a.rollNo || 0) - (b.rollNo || 0);
          }
          return (a.classAssigned || "").localeCompare(b.classAssigned || "");
        });

        setStudentRoster(list);
      } catch (err) {
        console.error("Failed to load student directory:", err);
      } finally {
        setLoadingStudents(false);
      }
    };
    loadStudentDirectory();
  }, []);

  useEffect(() => {
    const qUsers = query(collection(db, "users"), where("role", "==", "alumni"));
    const unsubUsers = onSnapshot(qUsers, async (usersSnap) => {
      const basicAlumni = usersSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));

      try {
        const profilesSnap = await getDocs(collection(db, "alumni_profiles"));
        const profilesMap = new Map();
        profilesSnap.docs.forEach((p) => profilesMap.set(p.id, p.data()));

        const merged = basicAlumni.map((u) => {
          const prof = profilesMap.get(u.uid) || {};
          return {
            uid: u.uid,
            name: prof.name || u.name,
            email: prof.email || u.email,
            avatar: prof.avatar || u.avatar || "",
            passingYear: sanitizeField(prof.passingYear) || sanitizeField(u.passingYear) || "",
            degree: sanitizeField(prof.degree) || "",
            college: sanitizeField(prof.college) || "",
            profession: sanitizeField(prof.profession) || "",
            company: sanitizeField(prof.company) || "",
            city: sanitizeField(prof.city) || "",
            phone: sanitizeField(prof.phone) || "",
            linkedin: sanitizeField(prof.linkedin) || "",
            bio: sanitizeField(prof.bio) || ""
          };
        });

        setAlumniRoster(merged);
      } catch (err) {
        console.warn("Could not merge alumni profiles:", err);
        setAlumniRoster(basicAlumni);
      } finally {
        setLoadingAlumni(false);
      }
    });

    return () => unsubUsers();
  }, []);

  const handleOpenAlumniDetails = async (alumnus) => {
    setSelectedAlumni(alumnus);
    setLoadingAlumniModal(true);

    try {
      const snap = await getDoc(doc(db, "alumni_profiles", alumnus.uid));
      if (snap.exists()) {
        const pData = snap.data();
        setSelectedAlumni((prev) => ({
          ...prev,
          ...pData,
          name: pData.name || prev.name,
          email: pData.email || prev.email,
          avatar: pData.avatar || prev.avatar,
          passingYear: sanitizeField(pData.passingYear) || prev.passingYear,
          degree: sanitizeField(pData.degree) || prev.degree,
          college: sanitizeField(pData.college) || prev.college,
          profession: sanitizeField(pData.profession) || prev.profession,
          company: sanitizeField(pData.company) || prev.company,
          city: sanitizeField(pData.city) || prev.city,
          phone: sanitizeField(pData.phone) || prev.phone,
          linkedin: sanitizeField(pData.linkedin) || prev.linkedin,
          bio: sanitizeField(pData.bio) || prev.bio
        }));
      }
    } catch (err) {
      console.error("Could not fetch full alumni details:", err);
    } finally {
      setLoadingAlumniModal(false);
    }
  };

  if (selectedStudent) {
    const adminProxyProfile = {
      ...profile,
      classAssigned: selectedStudent.classAssigned,
      name: `${profile.name} (Admin)`
    };

    return <StudentDetailView student={selectedStudent} profile={adminProxyProfile} onBack={() => setSelectedStudent(null)} />;
  }

  const filteredStudents = studentRoster.filter((s) => {
    const matchSearch = (s.name || "").toLowerCase().includes(searchStudent.toLowerCase()) || String(s.rollNo || "").includes(searchStudent);
    const matchClass = classFilter === "All Classes" || s.classAssigned === classFilter;
    return matchSearch && matchClass;
  });

  const filteredAlumni = alumniRoster.filter((a) => {
    const queryTerm = searchAlumni.toLowerCase().trim();
    if (!queryTerm) return true;
    return (
      (a.name || "").toLowerCase().includes(queryTerm) ||
      (a.email || "").toLowerCase().includes(queryTerm) ||
      (a.profession || "").toLowerCase().includes(queryTerm) ||
      (a.company || "").toLowerCase().includes(queryTerm) ||
      (a.college || "").toLowerCase().includes(queryTerm) ||
      (a.degree || "").toLowerCase().includes(queryTerm) ||
      (a.city || "").toLowerCase().includes(queryTerm) ||
      String(a.passingYear || "").toLowerCase().includes(queryTerm)
    );
  });

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Global Directory"
        subtitle="Central institutional directory for enrolled students and verified G.E.S. alumni."
        actions={
          <div className="bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200/80 dark:border-slate-800 inline-flex gap-1">
            <button
              type="button"
              onClick={() => setActiveDirectory("students")}
              className={`h-8 px-3 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                activeDirectory === "students"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Users size={14} /> Students ({studentRoster.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveDirectory("alumni")}
              className={`h-8 px-3 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                activeDirectory === "alumni"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <GraduationCap size={14} /> Alumni ({alumniRoster.length})
            </button>
          </div>
        }
      />

      {/* 1. ENROLLED STUDENTS DIRECTORY */}
      {activeDirectory === "students" && (
        <div className="surface-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row justify-between gap-3">
            <div className="relative w-full sm:w-56">
              <Filter size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                aria-label="Filter by class"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="control-input pl-9 pr-8 appearance-none cursor-pointer h-9 text-xs"
              >
                <option value="All Classes">All Classes</option>
                {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            <div className="relative w-full sm:w-72">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                aria-label="Search student name or roll number"
                value={searchStudent}
                onChange={(e) => setSearchStudent(e.target.value)}
                placeholder="Search student name or roll no..."
                className="control-input pl-9 h-9 text-xs"
              />
            </div>
          </div>

          <div className="p-5">
            {loadingStudents ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {Array.from({ length: 10 }).map((_, i) => <SkeletonCard key={i} lines={1} />)}
              </div>
            ) : filteredStudents.length === 0 ? (
              <EmptyState
                icon={UserSquare2}
                title="No students found"
                description={classFilter !== "All Classes" ? `No student profiles exist for ${classFilter} yet.` : "There are no students matching your query."}
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {filteredStudents.map((s) => (
                  <div
                    key={s.uid}
                    onClick={() => setSelectedStudent(s)}
                    className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-white dark:hover:bg-slate-900 transition-colors flex flex-col items-center text-center cursor-pointer group"
                  >
                    <StatusBadge tone="slate" className="mb-3">{s.classAssigned}</StatusBadge>
                    <div
                      className="w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-sm mb-2.5 overflow-hidden border border-indigo-200/60 dark:border-indigo-800 cursor-zoom-in shrink-0"
                      onClick={(e) => {
                        if (s.avatar) {
                          e.stopPropagation();
                          setLightboxImage(s.avatar);
                        }
                      }}
                    >
                      {s.avatar ? (
                        <img src={s.avatar} alt={s.name} className="w-full h-full object-cover" />
                      ) : (
                        initials(s.name) || <UserSquare2 size={18} />
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      Roll #{s.rollNo}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate w-full mt-0.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {s.name}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. ALUMNI DIRECTORY */}
      {activeDirectory === "alumni" && (
        <div className="surface-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified graduates of Gowalkot Education Society
            </p>
            <div className="relative w-full sm:w-80">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                aria-label="Search alumni"
                value={searchAlumni}
                onChange={(e) => setSearchAlumni(e.target.value)}
                placeholder="Search alumni by name, college, role..."
                className="control-input pl-9 h-9 text-xs"
              />
            </div>
          </div>

          <div className="p-5">
            {loadingAlumni ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} lines={2} />)}
              </div>
            ) : filteredAlumni.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title="No alumni found"
                description="No alumni accounts match your search filters."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredAlumni.map((alumnus) => (
                  <div
                    key={alumnus.uid}
                    onClick={() => handleOpenAlumniDetails(alumnus)}
                    className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-white dark:hover:bg-slate-900 transition-colors flex flex-col justify-between gap-3.5 cursor-pointer group"
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-sm shrink-0 overflow-hidden border border-indigo-200/60 dark:border-indigo-800 cursor-zoom-in"
                        onClick={(e) => {
                          if (alumnus.avatar) {
                            e.stopPropagation();
                            setLightboxImage(alumnus.avatar);
                          }
                        }}
                      >
                        {alumnus.avatar ? (
                          <img src={alumnus.avatar} alt={alumnus.name} className="w-full h-full object-cover" />
                        ) : (
                          initials(alumnus.name) || <GraduationCap size={20} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                          {alumnus.name}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                          {formatOccupationSubtitle(alumnus)}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate flex items-center gap-1 mt-1">
                          <Mail size={11} /> {alumnus.email}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                      <StatusBadge tone="indigo">
                        {alumnus.passingYear ? `Batch ${alumnus.passingYear}` : "Graduate"}
                      </StatusBadge>
                      <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                        View Profile <ArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ALUMNI PROFILE MODAL */}
      <ModalShell
        open={Boolean(selectedAlumni)}
        onClose={() => setSelectedAlumni(null)}
        maxWidth="lg"
        title={selectedAlumni?.name || "Alumnus Profile"}
        description="G.E.S. Alumnus Profile"
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-xs">
            {initials(selectedAlumni?.name) || <GraduationCap size={18} />}
          </div>
        }
        footer={
          <button type="button" onClick={() => setSelectedAlumni(null)} className="btn-secondary h-9 px-4 text-xs">
            Close Profile
          </button>
        }
      >
        {selectedAlumni && (
          loadingAlumniModal ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <SkeletonCard lines={1} hasIcon={false} />
              <SkeletonCard lines={1} hasIcon={false} />
              <SkeletonCard lines={1} hasIcon={false} />
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h4 className="card-label mb-2.5">School &amp; Higher Education</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <DetailCard label="School Batch" value={selectedAlumni.passingYear ? `Class of ${selectedAlumni.passingYear}` : "Not Specified"} />
                  <DetailCard label="Degree / Stream" value={selectedAlumni.degree || "Not Specified"} />
                  <DetailCard label="College / University" value={selectedAlumni.college || "Not Specified"} />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
                <h4 className="card-label mb-2.5">Career &amp; Location</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <DetailCard label="Profession" value={selectedAlumni.profession || "Not Specified"} />
                  <DetailCard label="Company" value={selectedAlumni.company || selectedAlumni.college || "Not Specified"} />
                  <DetailCard label="Current City" value={selectedAlumni.city || "Not Specified"} />
                </div>
              </div>

              {selectedAlumni.bio && (
                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
                  <h4 className="card-label mb-2">Bio &amp; Advice</h4>
                  <p className="surface-subtle p-3.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed italic">
                    &ldquo;{selectedAlumni.bio}&rdquo;
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
                <h4 className="card-label mb-2.5">Contact &amp; Links</h4>
                <div className="flex flex-wrap gap-2.5">
                  {selectedAlumni.email && (
                    <a href={`mailto:${selectedAlumni.email}`} className="btn-primary h-9 px-3.5 text-xs">
                      <Mail size={14} /> {selectedAlumni.email}
                    </a>
                  )}
                  {selectedAlumni.phone && (
                    <a href={`tel:${selectedAlumni.phone}`} className="btn-secondary h-9 px-3.5 text-xs">
                      <Phone size={14} /> {selectedAlumni.phone}
                    </a>
                  )}
                  {selectedAlumni.linkedin && (
                    <a href={selectedAlumni.linkedin} target="_blank" rel="noreferrer" className="btn-secondary h-9 px-3.5 text-xs">
                      <Globe size={14} /> LinkedIn <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )
        )}
      </ModalShell>

      <ImageLightbox src={lightboxImage} isOpen={!!lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
}

function DetailCard({ label, value }) {
  return (
    <div className="surface-subtle p-3">
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">{value}</p>
    </div>
  );
}
