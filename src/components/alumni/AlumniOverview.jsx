import React, { useState, useEffect } from "react";
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  serverTimestamp,
  doc,
  getDoc,
  arrayUnion,
  arrayRemove,
} from "firebase/firestore";
import {
  GraduationCap,
  Megaphone,
  Users,
  Heart,
  CalendarDays,
  MapPin,
  Mail,
  Briefcase,
  Plus,
  Search,
  Send,
  Building,
  Award,
  MessageSquare,
  ThumbsUp,
  ExternalLink,
  Phone,
  Globe,
  Video,
  Target,
  X,
} from "lucide-react";
import { db } from "../../firebase";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
  SkeletonCard,
  ModalShell,
} from "../ui";
import {
  initials,
  getTimeGreeting,
  getFirstName,
  formatDate,
  formatRelativeTime,
} from "../../lib/format";
import { useNotifications } from "../../contexts/NotificationContext";

const POST_TAG_TONE = {
  Memory: "indigo",
  "Career Milestone": "emerald",
  Advice: "sky",
  Meetup: "amber",
};

const JOB_TYPE_TONE = {
  "Full-Time": "emerald",
  Internship: "sky",
  "Part-Time": "amber",
  Freelance: "violet",
};

export default function AlumniOverview({ profile }) {
  const { pushToast } = useNotifications();
  const [activeSubTab, setActiveSubTab] = useState("feed");

  // Data States
  const [announcements, setAnnouncements] = useState([]);
  const [alumniPosts, setAlumniPosts] = useState([]);
  const [alumniNetwork, setAlumniNetwork] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Search State
  const [searchAlumni, setSearchAlumni] = useState("");

  // Modal States
  const [showPostModal, setShowPostModal] = useState(false);
  const [showJobModal, setShowJobModal] = useState(false);
  const [showDonateModal, setShowDonateModal] = useState(false);

  // Detailed Alumni Profile Modal State
  const [viewingAlumni, setViewingAlumni] = useState(null);
  const [loadingAlumniDetails, setLoadingAlumniDetails] = useState(false);

  // Form States
  const [newPostText, setNewPostText] = useState("");
  const [newPostTag, setNewPostTag] = useState("Memory");
  const [postingStory, setPostingStory] = useState(false);

  const [jobForm, setJobForm] = useState({
    title: "",
    company: "",
    location: "",
    type: "Full-Time",
    link: "",
    description: "",
  });
  const [postingJob, setPostingJob] = useState(false);

  const [donationPledge, setDonationPledge] = useState(5000);

  const greeting = getTimeGreeting();
  const formattedName = getFirstName(profile?.name || "Alumni");

  // Helper to sanitize placeholder strings
  const sanitizeField = (val) => {
    if (!val) return "";
    const clean = String(val).trim();
    if (
      clean === "-" ||
      clean.toLowerCase() === "n/a" ||
      clean.toLowerCase() === "none" ||
      clean.toLowerCase() === "nil"
    ) {
      return "";
    }
    return clean;
  };

  // Dynamic formatting of occupation / education subtitle for directory cards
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

  // ---------------------------------------------------------------------------
  // REAL-TIME DATA LISTENERS
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const qAnnouncements = query(
      collection(db, "feed_posts"),
      orderBy("timestamp", "desc")
    );
    const unsubAnnounce = onSnapshot(
      qAnnouncements,
      (snap) => {
        const allPosts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const relevant = allPosts.filter(
          (p) => !p.targetRole || p.targetRole === "all" || p.targetRole === "alumni"
        );
        setAnnouncements(relevant);
      },
      (err) => console.error("Alumni announcements listener error:", err)
    );

    const qEvents = query(collection(db, "school_events"), orderBy("dateStr", "asc"));
    const unsubEvents = onSnapshot(
      qEvents,
      (snap) => {
        const allEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const relevantEvents = allEvents.filter(
          (e) =>
            !e.targetAudience ||
            e.targetAudience === "all" ||
            e.targetAudience === "alumni"
        );
        setEvents(relevantEvents);
      },
      (err) => console.error("Alumni events listener error:", err)
    );

    const qPosts = query(collection(db, "alumni_posts"), orderBy("timestamp", "desc"));
    const unsubPosts = onSnapshot(
      qPosts,
      (snap) => {
        setAlumniPosts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => console.error("Alumni posts listener error:", err)
    );

    const qJobs = query(collection(db, "alumni_jobs"), orderBy("timestamp", "desc"));
    const unsubJobs = onSnapshot(
      qJobs,
      (snap) => {
        setJobs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => console.error("Alumni jobs listener error:", err)
    );

    const qUsers = query(collection(db, "users"), where("role", "==", "alumni"));
    const qProfiles = collection(db, "alumni_profiles");

    let latestUsers = [];
    let latestProfiles = {};

    const syncDirectoryRoster = () => {
      const list = [];
      const seenUids = new Set();

      latestUsers.forEach((u) => {
        const s = (u.status || "").toLowerCase().trim();
        if (s !== "pending" && s !== "pending_approval" && u.active !== false) {
          seenUids.add(u.uid);
          list.push({
            ...u,
            ...(latestProfiles[u.uid] || {}),
          });
        }
      });

      Object.keys(latestProfiles).forEach((uid) => {
        if (!seenUids.has(uid)) {
          list.push({ uid, ...latestProfiles[uid] });
        }
      });

      list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      setAlumniNetwork(list);
      setLoading(false);
    };

    const unsubUsers = onSnapshot(
      qUsers,
      (snap) => {
        latestUsers = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
        syncDirectoryRoster();
      },
      () => setLoading(false)
    );

    const unsubProfiles = onSnapshot(
      qProfiles,
      (snap) => {
        const pMap = {};
        snap.docs.forEach((d) => {
          pMap[d.id] = d.data();
        });
        latestProfiles = pMap;
        syncDirectoryRoster();
      },
      () => setLoading(false)
    );

    return () => {
      unsubAnnounce();
      unsubEvents();
      unsubPosts();
      unsubJobs();
      unsubUsers();
      unsubProfiles();
    };
  }, []);

  const upcomingEvents = events.filter(
    (e) => e.status !== "Completed" && e.status !== "Cancelled"
  );
  const nextEvent = upcomingEvents.length > 0 ? upcomingEvents[0] : null;

  const getNextEventLabel = () => {
    if (!nextEvent || !nextEvent.dateStr) return "TBA";
    try {
      const d = new Date(`${nextEvent.dateStr}T00:00:00`);
      return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    } catch {
      return nextEvent.dateStr;
    }
  };

  const handleOpenAlumniProfile = async (alumnus) => {
    setLoadingAlumniDetails(true);
    setViewingAlumni({
      uid: alumnus.uid,
      name: alumnus.name || "Alumni Member",
      email: alumnus.email || "",
      avatar: alumnus.avatar || "",
      passingYear: sanitizeField(alumnus.passingYear),
      degree: sanitizeField(alumnus.degree),
      college: sanitizeField(alumnus.college),
      profession: sanitizeField(alumnus.profession),
      company: sanitizeField(alumnus.company),
      city: sanitizeField(alumnus.city),
      phone: sanitizeField(alumnus.phone),
      linkedin: sanitizeField(alumnus.linkedin),
      bio: sanitizeField(alumnus.bio),
    });

    try {
      const snap = await getDoc(doc(db, "alumni_profiles", alumnus.uid));
      if (snap.exists()) {
        const pData = snap.data();
        setViewingAlumni((prev) => ({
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
          bio: sanitizeField(pData.bio) || prev.bio,
        }));
      }
    } catch (err) {
      console.error("Could not fetch alumni profile:", err);
    } finally {
      setLoadingAlumniDetails(false);
    }
  };

  const toggleRsvp = async (eventItem) => {
    const isAttending = eventItem.attendees?.includes(profile?.uid);
    try {
      const eventRef = doc(db, "school_events", eventItem.id);
      if (isAttending) {
        await updateDoc(eventRef, {
          attendees: arrayRemove(profile.uid),
        });
        pushToast(
          "RSVP Cancelled",
          `Attendance status updated for "${eventItem.title}".`,
          "info"
        );
      } else {
        await updateDoc(eventRef, {
          attendees: arrayUnion(profile.uid),
        });
        pushToast(
          "RSVP Confirmed 🎉",
          `You are marked as attending "${eventItem.title}".`,
          "success"
        );
      }
    } catch (err) {
      console.error("RSVP update error:", err);
      pushToast("Error", "Could not update RSVP status.", "error");
    }
  };

  const toggleLikePost = async (post) => {
    const likedList = Array.isArray(post.likedBy) ? post.likedBy : [];
    const hasLiked = likedList.includes(profile.uid);
    const nextCount = hasLiked
      ? Math.max(0, (post.likes || likedList.length) - 1)
      : (post.likes || likedList.length) + 1;
    try {
      await updateDoc(doc(db, "alumni_posts", post.id), {
        likedBy: hasLiked ? arrayRemove(profile.uid) : arrayUnion(profile.uid),
        likes: nextCount,
      });
    } catch (err) {
      console.error("Like post error:", err);
      pushToast("Error", "Could not update like right now.", "error");
    }
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!newPostText.trim()) return;
    setPostingStory(true);
    try {
      await addDoc(collection(db, "alumni_posts"), {
        authorName: profile.name,
        authorUid: profile.uid,
        authorEmail: profile.email || "",
        content: newPostText.trim(),
        tag: newPostTag,
        likes: 0,
        likedBy: [],
        timestamp: serverTimestamp(),
      });
      pushToast(
        "Story Shared",
        "Your update is now live on the Alumni Community Wall!",
        "success"
      );
      setNewPostText("");
      setShowPostModal(false);
    } catch (err) {
      pushToast("Error", "Could not share update. Try again.", "error");
    } finally {
      setPostingStory(false);
    }
  };

  const handleCreateJob = async (e) => {
    e.preventDefault();
    if (!jobForm.title.trim() || !jobForm.company.trim()) return;
    setPostingJob(true);
    try {
      await addDoc(collection(db, "alumni_jobs"), {
        ...jobForm,
        postedBy: profile.name,
        postedByUid: profile.uid,
        posterEmail: profile.email || "",
        timestamp: serverTimestamp(),
      });
      pushToast(
        "Opportunity Posted",
        "Job/Internship added to the Alumni Career Board!",
        "success"
      );
      setJobForm({
        title: "",
        company: "",
        location: "",
        type: "Full-Time",
        link: "",
        description: "",
      });
      setShowJobModal(false);
    } catch (err) {
      pushToast("Error", "Could not post opportunity.", "error");
    } finally {
      setPostingJob(false);
    }
  };

  const handlePledgeSubmit = () => {
    pushToast(
      "Pledge Recorded",
      `Thank you, ${formattedName}! Your support of ₹${donationPledge.toLocaleString(
        "en-IN"
      )} helps build future facilities at GES.`,
      "success"
    );
    setShowDonateModal(false);
  };

  const filteredDirectory = alumniNetwork.filter((a) => {
    const queryTerm = searchAlumni.toLowerCase().trim();
    if (!queryTerm) return true;
    const matchName = (a.name || "").toLowerCase().includes(queryTerm);
    const matchEmail = (a.email || "").toLowerCase().includes(queryTerm);
    const matchProfession = (a.profession || "").toLowerCase().includes(queryTerm);
    const matchCompany = (a.company || "").toLowerCase().includes(queryTerm);
    const matchCollege = (a.college || "").toLowerCase().includes(queryTerm);
    const matchDegree = (a.degree || "").toLowerCase().includes(queryTerm);
    const matchCity = (a.city || "").toLowerCase().includes(queryTerm);
    const matchYear = String(a.passingYear || "").toLowerCase().includes(queryTerm);
    return (
      matchName ||
      matchEmail ||
      matchProfession ||
      matchCompany ||
      matchCollege ||
      matchDegree ||
      matchCity ||
      matchYear
    );
  });

  const subTabs = [
    { id: "feed", label: "Community Wall", icon: MessageSquare },
    { id: "directory", label: "Alumni Directory", icon: Users },
    {
      id: "events",
      label: `Reunions & Events (${upcomingEvents.length})`,
      icon: CalendarDays,
    },
    { id: "careers", label: "Careers & Mentorship", icon: Briefcase },
    { id: "giving", label: "Campus Impact", icon: Heart },
  ];

  return (
    <div className="space-y-6 animate-in fade-in pb-16">
      {/* ALUMNI ASSOCIATION MASTHEAD */}
      <section className="academic-masthead p-5 sm:p-6">
        <div className="absolute inset-0 bg-academic-pattern opacity-45 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                G.E.S. Alumni Association
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-semibold text-emerald-100">
                <GraduationCap size={12} className="text-emerald-300 shrink-0" />
                Verified Alumni • Active Member
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-white leading-tight">
              {greeting}, {formattedName}
            </h1>
            <p className="text-sm text-slate-200/90 max-w-2xl leading-relaxed">
              Reconnect with fellow GES graduates, share milestones, mentor students, and explore career openings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowJobModal(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors"
            >
              <Briefcase size={15} /> Post Job
            </button>
            <button
              type="button"
              onClick={() => setShowDonateModal(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-md bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-semibold shadow-sm transition-colors"
            >
              <Heart size={14} /> Giving Fund
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-md bg-white hover:bg-gold-50 text-navy-900 text-xs font-semibold shadow-sm transition-colors"
            >
              <Plus size={15} /> Share Update
            </button>
          </div>
        </div>
      </section>

      {/* 3-METRIC ROW */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Network"
          value={alumniNetwork.length || 1}
          loading={loading}
          icon={Users}
          tone="navy"
          meta="Registered alumni"
          onClick={() => setActiveSubTab("directory")}
        />
        <StatCard
          label="Open Careers"
          value={jobs.length + 1}
          icon={Briefcase}
          tone="sky"
          meta="Active job postings"
          onClick={() => setActiveSubTab("careers")}
        />
        <StatCard
          label="Next Reunion / Event"
          value={getNextEventLabel()}
          icon={CalendarDays}
          tone="amber"
          meta={`${upcomingEvents.length} upcoming`}
          onClick={() => setActiveSubTab("events")}
        />
      </div>

      {/* SEGMENTED SUB-TABS */}
      <div
        role="tablist"
        aria-label="Alumni sections"
        className="flex bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl overflow-x-auto scroll-thin gap-1"
      >
        {subTabs.map((t) => {
          const Icon = t.icon;
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSubTab(t.id)}
              className={`flex-1 min-w-[140px] h-9 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-shadow ${
                active
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: COMMUNITY WALL */}
      {activeSubTab === "feed" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in">
          <div className="lg:col-span-2 space-y-5">
            {/* Composer Bar */}
            <div className="surface-card p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-xs shrink-0">
                {initials(profile?.name)}
              </div>
              <button
                type="button"
                onClick={() => setShowPostModal(true)}
                className="flex-1 surface-subtle hover:border-indigo-300 dark:hover:border-indigo-700 text-slate-500 dark:text-slate-400 text-sm text-left px-4 h-10 rounded-lg transition-colors truncate"
              >
                Share a memory, career update, or message for fellow alumni...
              </button>
              <button
                type="button"
                onClick={() => setShowPostModal(true)}
                className="btn-primary h-10 px-4 shrink-0"
                aria-label="Write alumni story"
              >
                <Send size={15} />
              </button>
            </div>

            {alumniPosts.length === 0 ? (
              <div className="surface-card p-8">
                <EmptyState
                  icon={MessageSquare}
                  title="Be the first to post!"
                  description="Share your fondest memories from school days or let fellow alumni know what you're working on today."
                  action={
                    <button
                      type="button"
                      onClick={() => setShowPostModal(true)}
                      className="btn-primary h-10 text-xs"
                    >
                      Write First Story
                    </button>
                  }
                />
              </div>
            ) : (
              alumniPosts.map((post) => {
                const likedList = Array.isArray(post.likedBy) ? post.likedBy : [];
                const isLiked = likedList.includes(profile.uid);
                const likeCount =
                  typeof post.likes === "number" ? post.likes : likedList.length;

                return (
                  <div key={post.id} className="surface-card p-5 md:p-6 space-y-4">
                    <div className="flex justify-between items-start gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/60 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-xs shrink-0">
                          {initials(post.authorName)}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-semibold text-slate-900 dark:text-white text-sm truncate">
                            {post.authorName}
                          </h4>
                          <p className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                            {formatRelativeTime(post.timestamp)}
                          </p>
                        </div>
                      </div>
                      <StatusBadge tone={POST_TAG_TONE[post.tag] || "indigo"}>
                        #{post.tag || "Alumni"}
                      </StatusBadge>
                    </div>

                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap text-sm">
                      {post.content}
                    </p>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() => toggleLikePost(post)}
                        className={`flex items-center gap-1.5 transition-colors tabular-nums ${
                          isLiked
                            ? "text-indigo-600 dark:text-indigo-400 font-semibold"
                            : "hover:text-indigo-600 dark:hover:text-indigo-400"
                        }`}
                      >
                        <ThumbsUp
                          size={14}
                          className={
                            isLiked ? "fill-indigo-600/20 dark:fill-indigo-400/20" : ""
                          }
                        />
                        {isLiked ? "Liked" : "Like Story"}
                        {likeCount > 0 ? ` (${likeCount})` : ""}
                      </button>

                      {post.authorEmail && (
                        <a
                          href={`mailto:${post.authorEmail}`}
                          className="flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors ml-auto truncate"
                        >
                          <Mail size={14} /> Say Hello
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Sidebar: Campus Notices & Awards */}
          <div className="space-y-6">
            <div className="surface-card p-5 md:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Megaphone className="text-indigo-600 dark:text-indigo-400" size={17} />
                  Campus News &amp; Notices
                </h3>
              </div>

              {announcements.length === 0 ? (
                <EmptyState
                  compact
                  icon={Megaphone}
                  title="No recent notices"
                  description="Campus circulars will appear here."
                />
              ) : (
                <div className="space-y-3 max-h-[460px] overflow-y-auto scroll-thin pr-1">
                  {announcements.map((post) => (
                    <div key={post.id} className="surface-subtle p-3.5 rounded-lg space-y-1.5">
                      <h4 className="font-semibold text-slate-900 dark:text-white text-sm leading-snug">
                        {post.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                        {post.content}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums pt-1">
                        {post.timestamp
                          ? new Date(post.timestamp.toDate()).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "Recently"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-gradient-to-br from-amber-500 to-orange-600 dark:from-amber-600 dark:to-orange-700 p-6 rounded-xl text-white border border-amber-400/30 space-y-3">
              <div className="flex items-center gap-2.5">
                <Award size={22} className="text-amber-100 shrink-0" />
                <h4 className="text-base font-semibold">Distinguished Alumni</h4>
              </div>
              <p className="text-xs text-amber-50 leading-relaxed">
                Know a GES graduate who achieved a milestone or won an award? Nominate them for the annual alumni excellence showcase.
              </p>
              <button
                type="button"
                onClick={() =>
                  pushToast(
                    "Nomination Link",
                    "Email info@ges.edu with your nomination details.",
                    "info"
                  )
                }
                className="px-4 h-9 bg-white text-amber-800 hover:bg-amber-50 rounded-lg text-xs font-semibold transition-colors"
              >
                Nominate Graduate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ALUMNI DIRECTORY */}
      {activeSubTab === "directory" && (
        <div className="surface-card p-5 md:p-6 space-y-5 animate-in fade-in">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="text-indigo-600 dark:text-indigo-400" size={18} />
                Registered Alumni Network
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Select any alumnus to view education, career background, and direct contact details
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchAlumni}
                onChange={(e) => setSearchAlumni(e.target.value)}
                placeholder="Search name, college, role, batch..."
                aria-label="Search alumni directory"
                className="control-input pl-9 pr-8"
              />
              {searchAlumni && (
                <button
                  type="button"
                  onClick={() => setSearchAlumni("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Clear directory search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {filteredDirectory.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No alumni matching your search"
              description="Try clearing or adjusting your directory search query."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDirectory.map((alumni) => (
                <div
                  key={alumni.uid}
                  className="surface-subtle rounded-xl p-4 flex flex-col justify-between gap-3.5 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-sm shrink-0 overflow-hidden">
                      {alumni.avatar ? (
                        <img
                          src={alumni.avatar}
                          alt={alumni.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials(alumni.name) || <GraduationCap size={20} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-semibold text-slate-900 dark:text-white text-sm truncate">
                        {alumni.name}
                      </h4>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate mt-0.5">
                        {formatOccupationSubtitle(alumni)}
                      </p>
                      {alumni.email && (
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate flex items-center gap-1 mt-1">
                          <Mail size={11} /> {alumni.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
                    <StatusBadge tone="indigo">
                      <span className="tabular-nums">
                        {alumni.passingYear ? `Batch ${alumni.passingYear}` : "Graduate"}
                      </span>
                    </StatusBadge>
                    <button
                      type="button"
                      onClick={() => handleOpenAlumniProfile(alumni)}
                      className="btn-secondary h-8 px-3 text-xs text-indigo-600 dark:text-indigo-400"
                    >
                      View Profile
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REUNIONS & EVENTS */}
      {activeSubTab === "events" && (
        <div className="animate-in fade-in">
          {events.length === 0 ? (
            <div className="surface-card p-8">
              <EmptyState
                icon={CalendarDays}
                title="No Upcoming Reunions Scheduled"
                description="School leadership will publish silver jubilee reunions, career webinars, and meetups here."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {events.map((ev, index) => {
                const isAttending = ev.attendees?.includes(profile?.uid);
                const isGrandReunion =
                  ev.type?.toLowerCase().includes("reunion") || index === 0;
                const attendeeCount = ev.attendees?.length || 0;

                return (
                  <div
                    key={ev.id}
                    className={`surface-card p-5 md:p-6 flex flex-col justify-between gap-5 ${
                      isGrandReunion
                        ? "border-indigo-300 dark:border-indigo-700 bg-indigo-50/30 dark:bg-indigo-950/15"
                        : ""
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge tone={isGrandReunion ? "amber" : "sky"}>
                          {ev.type || "Alumni Event"}
                        </StatusBadge>
                        {isAttending && (
                          <StatusBadge tone="emerald" dot>
                            Attending
                          </StatusBadge>
                        )}
                      </div>

                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {ev.title}
                      </h3>

                      {ev.description && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {ev.description}
                        </p>
                      )}

                      <div className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 pt-1 tabular-nums">
                        <div className="flex items-center gap-2">
                          <CalendarDays size={14} className="text-indigo-500 shrink-0" />
                          <span>
                            {formatDate(ev.dateStr)} • {ev.timeStr}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin size={14} className="text-indigo-500 shrink-0" />
                          <span>{ev.location}</span>
                        </div>
                        {ev.meetLink && (
                          <div className="flex items-center gap-2">
                            <Video size={14} className="text-sky-500 shrink-0" />
                            <a
                              href={ev.meetLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-indigo-600 dark:text-indigo-400 hover:underline truncate"
                            >
                              {ev.meetLink}
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        {isAttending
                          ? "You are registered"
                          : `${attendeeCount} Registered`}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleRsvp(ev)}
                        className={`h-9 px-4 rounded-lg text-xs font-semibold transition-colors ${
                          isAttending
                            ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                            : "btn-primary"
                        }`}
                      >
                        {isAttending ? "Attending (Cancel)" : "RSVP for Event"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CAREERS & OPPORTUNITIES */}
      {activeSubTab === "careers" && (
        <div className="space-y-5 animate-in fade-in">
          <div className="surface-card p-5 md:p-6 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Briefcase className="text-indigo-600 dark:text-indigo-400" size={18} />
                Opportunities &amp; Mentorship Board
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Post full-time roles, internships, or referrals for fellow graduates
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowJobModal(true)}
              className="btn-primary h-10 text-xs shrink-0"
            >
              <Plus size={15} /> Post Opportunity
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Built-in Featured Opportunity Card */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <StatusBadge tone="emerald">Full-Time</StatusBadge>
                  <h4 className="font-semibold text-slate-900 dark:text-white text-base mt-2">
                    Junior Data Analyst
                  </h4>
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 mt-0.5">
                    <Building size={13} /> Analytics Hub • Mumbai / Hybrid
                  </p>
                </div>
                <div className="w-9 h-9 rounded-lg surface-subtle flex items-center justify-center text-slate-400 shrink-0">
                  <Briefcase size={16} />
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Looking for fresh graduates with strong SQL, Python, and Dashboarding skills. GES alumni preferred for internal referral.
              </p>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs font-medium">
                <span className="text-slate-400 dark:text-slate-500">
                  Posted by GES Alumni
                </span>
                <a
                  href="mailto:info@ges.edu"
                  className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                >
                  Apply via Referral <ExternalLink size={12} />
                </a>
              </div>
            </div>

            {jobs.map((job) => (
              <div key={job.id} className="surface-card p-5 space-y-4">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <StatusBadge tone={JOB_TYPE_TONE[job.type] || "sky"}>
                      {job.type || "Opportunity"}
                    </StatusBadge>
                    <h4 className="font-semibold text-slate-900 dark:text-white text-base mt-2">
                      {job.title}
                    </h4>
                    <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 mt-0.5">
                      <Building size={13} /> {job.company} • {job.location || "Remote"}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-lg surface-subtle flex items-center justify-center text-slate-400 shrink-0">
                    <Briefcase size={16} />
                  </div>
                </div>

                {job.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                    {job.description}
                  </p>
                )}

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs font-medium">
                  <span className="text-slate-400 dark:text-slate-500">
                    Posted by {job.postedBy}
                  </span>
                  {job.link ? (
                    <a
                      href={job.link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                    >
                      Apply Online <ExternalLink size={12} />
                    </a>
                  ) : job.posterEmail ? (
                    <a
                      href={`mailto:${job.posterEmail}`}
                      className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                    >
                      Email Poster <Mail size={12} />
                    </a>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: CAMPUS IMPACT & GIVING */}
      {activeSubTab === "giving" && (
        <div className="space-y-6 animate-in fade-in">
          <div className="bg-gradient-to-br from-emerald-600 to-teal-700 dark:from-emerald-700 dark:to-teal-800 rounded-xl p-6 md:p-8 text-white border border-emerald-500/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div className="max-w-xl space-y-2">
              <span className="px-2.5 py-1 bg-white/15 rounded-md text-[11px] font-semibold uppercase tracking-wider text-emerald-100 inline-block">
                Annual Giving Campaign 2026-27
              </span>
              <h3 className="text-xl md:text-2xl font-semibold">
                Empower the Next Generation of GES Students
              </h3>
              <p className="text-emerald-50 text-xs sm:text-sm leading-relaxed">
                Your contributions sponsor student lab equipment, digital smartboards, sports kits, and need-based student scholarships.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDonateModal(true)}
              className="px-5 h-10 bg-white text-emerald-800 hover:bg-emerald-50 rounded-lg font-semibold text-xs transition-colors shrink-0"
            >
              Make a Pledge / Contribution
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <ImpactCard
              icon={Target}
              tone="indigo"
              title="Science Lab Modernization"
              description="Upgrading physics, chemistry, and biology apparatus for secondary school standards."
              raised="Raised: ₹2.4 Lakh"
              pct={78}
            />
            <ImpactCard
              icon={Heart}
              tone="emerald"
              title="Student Scholarship Fund"
              description="Need-based tuition sponsorships ensuring no student discontinues their academic journey."
              raised="Raised: ₹1.8 Lakh"
              pct={65}
            />
            <ImpactCard
              icon={Award}
              tone="amber"
              title="Sports & Athletics Complex"
              description="New turf maintenance, cricket kits, and track equipment for inter-school sports tournaments."
              raised="Raised: ₹90,000"
              pct={45}
            />
          </div>
        </div>
      )}

      {/* FULL ALUMNI PROFILE DETAILS MODAL */}
      <ModalShell
        open={Boolean(viewingAlumni)}
        onClose={() => setViewingAlumni(null)}
        maxWidth="lg"
        title={viewingAlumni?.name || "Alumni Profile"}
        description="GES Alumnus Profile"
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-xs">
            {initials(viewingAlumni?.name) || <GraduationCap size={18} />}
          </div>
        }
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setViewingAlumni(null)}
              className="btn-secondary h-9 text-xs"
            >
              Close
            </button>
          </div>
        }
      >
        {loadingAlumniDetails ? (
          <div className="space-y-3">
            <SkeletonCard lines={2} hasIcon={false} />
            <SkeletonCard lines={2} hasIcon={false} />
          </div>
        ) : (
          viewingAlumni && (
            <div className="space-y-5">
              <div>
                <h4 className="card-label text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 mb-2.5">
                  <GraduationCap size={14} /> School &amp; Higher Education
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <DetailCard
                    label="School Batch"
                    value={
                      viewingAlumni.passingYear
                        ? `Class of ${viewingAlumni.passingYear}`
                        : "Not Specified"
                    }
                  />
                  <DetailCard
                    label="Degree / Stream"
                    value={viewingAlumni.degree || "Not Specified"}
                  />
                  <DetailCard
                    label="College / University"
                    value={viewingAlumni.college || "Not Specified"}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <h4 className="card-label flex items-center gap-1.5 mb-2.5">
                  <Briefcase size={14} className="text-indigo-500" /> Career &amp; Location
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <DetailCard
                    label="Profession"
                    value={viewingAlumni.profession || "Not Specified"}
                  />
                  <DetailCard
                    label="Company"
                    value={viewingAlumni.company || viewingAlumni.college || "Not Specified"}
                  />
                  <DetailCard
                    label="Current City"
                    value={viewingAlumni.city || "Not Specified"}
                  />
                </div>
              </div>

              {viewingAlumni.bio && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <h4 className="card-label mb-2">Words of Advice / Bio</h4>
                  <p className="surface-subtle rounded-lg p-3.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed italic">
                    &ldquo;{viewingAlumni.bio}&rdquo;
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <h4 className="card-label">Direct Contact &amp; Networking</h4>
                <div className="flex flex-wrap gap-2.5">
                  {viewingAlumni.email && (
                    <a
                      href={`mailto:${viewingAlumni.email}`}
                      className="btn-primary h-9 text-xs"
                    >
                      <Mail size={14} /> Send Email
                    </a>
                  )}
                  {profile?.role === "admin" && viewingAlumni.phone && (
                    <a
                      href={`tel:${viewingAlumni.phone}`}
                      className="btn-secondary h-9 text-xs tabular-nums"
                    >
                      <Phone size={14} /> Call {viewingAlumni.phone}
                    </a>
                  )}
                  {viewingAlumni.linkedin && (
                    <a
                      href={viewingAlumni.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary h-9 text-xs text-sky-700 dark:text-sky-300"
                    >
                      <Globe size={14} /> LinkedIn Profile <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )
        )}
      </ModalShell>

      {/* POST STORY MODAL */}
      <ModalShell
        open={showPostModal}
        onClose={() => !postingStory && setShowPostModal(false)}
        maxWidth="md"
        title="Share Alumni Update"
        description="Publish a story, career update, or guidance note for graduates."
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <MessageSquare size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowPostModal(false)}
              disabled={postingStory}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="alumni-story-form"
              disabled={postingStory || !newPostText.trim()}
              className="btn-primary h-10 text-xs"
            >
              {postingStory ? "Publishing..." : "Post to Community"}
            </button>
          </div>
        }
      >
        <form id="alumni-story-form" onSubmit={handleCreatePost} className="space-y-4">
          <div>
            <label htmlFor="alumni-post-tag" className="block card-label mb-1.5">
              Category / Tag
            </label>
            <select
              id="alumni-post-tag"
              value={newPostTag}
              onChange={(e) => setNewPostTag(e.target.value)}
              className="control-input cursor-pointer"
            >
              <option value="Memory" className="bg-white dark:bg-slate-900">
                School Memory &amp; Nostalgia
              </option>
              <option value="Career Milestone" className="bg-white dark:bg-slate-900">
                Career Milestone / Promotion
              </option>
              <option value="Advice" className="bg-white dark:bg-slate-900">
                Advice for Current Students
              </option>
              <option value="Meetup" className="bg-white dark:bg-slate-900">
                Alumni Meetup / Gathering
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="alumni-post-text" className="block card-label mb-1.5">
              Your Story
            </label>
            <textarea
              id="alumni-post-text"
              rows={4}
              value={newPostText}
              onChange={(e) => setNewPostText(e.target.value)}
              placeholder="Write your story or memory here..."
              className="control-input h-28 py-2.5 resize-none"
              required
            />
          </div>
        </form>
      </ModalShell>

      {/* JOB MODAL */}
      <ModalShell
        open={showJobModal}
        onClose={() => !postingJob && setShowJobModal(false)}
        maxWidth="md"
        title="Post Career Opportunity"
        description="Share a full-time position, internship, or freelance opening."
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Briefcase size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowJobModal(false)}
              disabled={postingJob}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="alumni-job-form"
              disabled={postingJob}
              className="btn-primary h-10 text-xs"
            >
              {postingJob ? "Posting..." : "Publish Opportunity"}
            </button>
          </div>
        }
      >
        <form id="alumni-job-form" onSubmit={handleCreateJob} className="space-y-4">
          <div>
            <label htmlFor="job-title" className="block card-label mb-1.5">
              Job Title
            </label>
            <input
              id="job-title"
              type="text"
              placeholder="e.g. Software Engineer Intern, Marketing Associate"
              value={jobForm.title}
              onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
              className="control-input"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="job-company" className="block card-label mb-1.5">
                Company / Organization
              </label>
              <input
                id="job-company"
                type="text"
                placeholder="e.g. Tata Consultancy"
                value={jobForm.company}
                onChange={(e) => setJobForm({ ...jobForm, company: e.target.value })}
                className="control-input"
                required
              />
            </div>

            <div>
              <label htmlFor="job-type" className="block card-label mb-1.5">
                Employment Type
              </label>
              <select
                id="job-type"
                value={jobForm.type}
                onChange={(e) => setJobForm({ ...jobForm, type: e.target.value })}
                className="control-input cursor-pointer"
              >
                <option value="Full-Time" className="bg-white dark:bg-slate-900">
                  Full-Time
                </option>
                <option value="Internship" className="bg-white dark:bg-slate-900">
                  Internship
                </option>
                <option value="Part-Time" className="bg-white dark:bg-slate-900">
                  Part-Time
                </option>
                <option value="Freelance" className="bg-white dark:bg-slate-900">
                  Freelance / Gig
                </option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="job-location" className="block card-label mb-1.5">
              Location
            </label>
            <input
              id="job-location"
              type="text"
              placeholder="e.g. Mumbai, Chiplun, Remote"
              value={jobForm.location}
              onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
              className="control-input"
            />
          </div>

          <div>
            <label htmlFor="job-link" className="block card-label mb-1.5">
              Application URL or Email
            </label>
            <input
              id="job-link"
              type="text"
              placeholder="https://company.com/careers or hr@company.com"
              value={jobForm.link}
              onChange={(e) => setJobForm({ ...jobForm, link: e.target.value })}
              className="control-input"
            />
          </div>

          <div>
            <label htmlFor="job-desc" className="block card-label mb-1.5">
              Role Description
            </label>
            <textarea
              id="job-desc"
              rows={3}
              placeholder="Key responsibilities and qualifications..."
              value={jobForm.description}
              onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
              className="control-input h-24 py-2.5 resize-none"
            />
          </div>
        </form>
      </ModalShell>

      {/* DONATE MODAL */}
      <ModalShell
        open={showDonateModal}
        onClose={() => setShowDonateModal(false)}
        maxWidth="sm"
        title="Make a Contribution Pledge"
        description="Select your pledge tier to support the GES Student Development Fund."
        icon={
          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Heart size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowDonateModal(false)}
              className="btn-secondary h-10 text-xs"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handlePledgeSubmit}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold tabular-nums transition-colors"
            >
              Confirm Pledge (₹{donationPledge.toLocaleString("en-IN")})
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-3 gap-2.5">
          {[2500, 5000, 10000].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setDonationPledge(amt)}
              className={`py-3 rounded-xl text-xs font-semibold tabular-nums border transition-colors ${
                donationPledge === amt
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 hover:border-slate-300"
              }`}
            >
              ₹{amt.toLocaleString("en-IN")}
            </button>
          ))}
        </div>
      </ModalShell>
    </div>
  );
}

function ImpactCard({ icon: Icon, tone, title, description, raised, pct }) {
  const toneIconMap = {
    indigo: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400",
    emerald: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400",
    amber: "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400",
  };
  const barColorMap = {
    indigo: "bg-indigo-600 dark:bg-indigo-500",
    emerald: "bg-emerald-600 dark:bg-emerald-500",
    amber: "bg-amber-500",
  };

  return (
    <div className="surface-card p-5 space-y-3.5">
      <div
        className={`w-10 h-10 rounded-lg flex items-center justify-center ${
          toneIconMap[tone] || toneIconMap.indigo
        }`}
      >
        <Icon size={20} />
      </div>
      <div>
        <h4 className="font-semibold text-slate-900 dark:text-white text-base">{title}</h4>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mt-1">
          {description}
        </p>
      </div>
      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${barColorMap[tone] || barColorMap.indigo}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex justify-between tabular-nums">
        <span>{raised}</span>
        <span className="font-semibold text-slate-900 dark:text-white">{pct}% Funded</span>
      </p>
    </div>
  );
}

function DetailCard({ label, value }) {
  return (
    <div className="surface-subtle rounded-lg p-3">
      <p className="card-label">{label}</p>
      <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate tabular-nums">
        {value}
      </p>
    </div>
  );
}
