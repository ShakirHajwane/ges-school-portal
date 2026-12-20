import React, { useState, useEffect, useId } from "react";
import {
  collection, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, query, orderBy, onSnapshot
} from "firebase/firestore";
import {
  Megaphone, CalendarDays, Plus, Trash2, Edit3,
  MapPin, Clock, Search, Globe, Loader2
} from "lucide-react";
import { db } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { PageHeader, StatusBadge, EmptyState, SkeletonCard, ModalShell } from "../ui";
import { ConfirmDialog } from "../shared/UIBits";
import { formatDate, formatRelativeTime } from "../../lib/format";

const TARGET_ROLES = [
  { id: "all", label: "All Campus (Everyone)" },
  { id: "student", label: "Students Only" },
  { id: "staff", label: "Teaching Staff Only" },
  { id: "non_teaching", label: "Non-Teaching Staff" },
  { id: "alumni", label: "Alumni Network Only" }
];

const EVENT_TYPES = [
  "Alumni Reunion & Meetup",
  "Academic & Career Webinar",
  "School Assembly & Function",
  "Sports & Athletics Event",
  "Exam & Logistics Setup"
];

export default function AdminTimeline({ profile }) {
  const { pushToast } = useNotifications();
  const baseId = useId();
  const [activeTab, setActiveTab] = useState("announcements"); // "announcements" | "events"

  // ANNOUNCEMENTS STATE
  const [announcements, setAnnouncements] = useState([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);
  const [searchPost, setSearchPost] = useState("");
  const [showPostModal, setShowPostModal] = useState(false);
  const [editingPostId, setEditingPostId] = useState(null);
  const [postForm, setPostForm] = useState({
    title: "",
    content: "",
    targetRole: "all",
    priority: "Normal",
    category: "General Notice"
  });
  const [savingPost, setSavingPost] = useState(false);

  // EVENTS STATE
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [searchEvent, setSearchEvent] = useState("");
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [eventForm, setEventForm] = useState({
    title: "",
    type: "Alumni Reunion & Meetup",
    targetAudience: "alumni",
    dateStr: "",
    timeStr: "05:00 PM IST",
    location: "Main Auditorium, Chiplun",
    description: "",
    meetLink: "",
    status: "Upcoming"
  });
  const [savingEvent, setSavingEvent] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  useEffect(() => {
    const qPosts = query(collection(db, "feed_posts"), orderBy("timestamp", "desc"));
    const unsubPosts = onSnapshot(qPosts, (snap) => {
      setAnnouncements(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoadingAnnouncements(false);
    }, (err) => {
      console.error("Error loading feed posts:", err);
      setLoadingAnnouncements(false);
    });

    const qEvents = query(collection(db, "school_events"), orderBy("timestamp", "desc"));
    const unsubEvents = onSnapshot(qEvents, (snap) => {
      setEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoadingEvents(false);
    }, (err) => {
      console.error("Error loading school events:", err);
      setLoadingEvents(false);
    });

    return () => {
      unsubPosts();
      unsubEvents();
    };
  }, []);

  const handleOpenPostModal = (post = null) => {
    if (post) {
      setEditingPostId(post.id);
      setPostForm({
        title: post.title || "",
        content: post.content || "",
        targetRole: post.targetRole || "all",
        priority: post.priority || "Normal",
        category: post.category || "General Notice"
      });
    } else {
      setEditingPostId(null);
      setPostForm({
        title: "",
        content: "",
        targetRole: "all",
        priority: "Normal",
        category: "General Notice"
      });
    }
    setShowPostModal(true);
  };

  const handleSavePost = async (e) => {
    e.preventDefault();
    if (!postForm.title.trim() || !postForm.content.trim()) return;

    setSavingPost(true);
    try {
      const payload = {
        title: postForm.title.trim(),
        content: postForm.content.trim(),
        targetRole: postForm.targetRole,
        priority: postForm.priority,
        category: postForm.category,
        author: profile.name || "School Office",
        authorRole: "admin",
        updatedAt: serverTimestamp()
      };

      if (editingPostId) {
        await updateDoc(doc(db, "feed_posts", editingPostId), payload);
        pushToast("Updated", "Circular updated successfully.", "success");
      } else {
        payload.timestamp = serverTimestamp();
        await addDoc(collection(db, "feed_posts"), payload);
        pushToast("Published", "Circular broadcasted to campus portals.", "success");
      }
      setShowPostModal(false);
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not publish circular.", "error");
    } finally {
      setSavingPost(false);
    }
  };

  const handleOpenEventModal = (event = null) => {
    if (event) {
      setEditingEventId(event.id);
      setEventForm({
        title: event.title || "",
        type: event.type || "Alumni Reunion & Meetup",
        targetAudience: event.targetAudience || "alumni",
        dateStr: event.dateStr || "",
        timeStr: event.timeStr || "05:00 PM IST",
        location: event.location || "Main Auditorium, Chiplun",
        description: event.description || "",
        meetLink: event.meetLink || "",
        status: event.status || "Upcoming"
      });
    } else {
      const nextWeek = new Date(Date.now() + 86400000 * 7);
      const localNextWeek = `${nextWeek.getFullYear()}-${String(nextWeek.getMonth() + 1).padStart(2, "0")}-${String(nextWeek.getDate()).padStart(2, "0")}`;
      setEditingEventId(null);
      setEventForm({
        title: "",
        type: "Alumni Reunion & Meetup",
        targetAudience: "alumni",
        dateStr: localNextWeek,
        timeStr: "05:00 PM IST",
        location: "Main Auditorium, Chiplun",
        description: "",
        meetLink: "",
        status: "Upcoming"
      });
    }
    setShowEventModal(true);
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    if (!eventForm.title.trim() || !eventForm.dateStr) return;

    setSavingEvent(true);
    try {
      const payload = {
        title: eventForm.title.trim(),
        type: eventForm.type,
        targetAudience: eventForm.targetAudience,
        dateStr: eventForm.dateStr,
        timeStr: eventForm.timeStr.trim(),
        location: eventForm.location.trim(),
        description: eventForm.description.trim(),
        meetLink: eventForm.meetLink.trim(),
        status: eventForm.status,
        createdBy: profile.name || "Administrator",
        updatedAt: serverTimestamp()
      };

      if (editingEventId) {
        await updateDoc(doc(db, "school_events", editingEventId), payload);
        pushToast("Event Updated", "Meetup/Event details saved.", "success");
      } else {
        payload.timestamp = serverTimestamp();
        await addDoc(collection(db, "school_events"), payload);
        pushToast("Event Scheduled", "Meetup/Event is now live on member portals.", "success");
      }
      setShowEventModal(false);
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not save event details.", "error");
    } finally {
      setSavingEvent(false);
    }
  };

  const executeConfirmDelete = async () => {
    const target = confirmDelete;
    setConfirmDelete(null);
    if (!target) return;

    try {
      if (target.kind === "post") {
        await deleteDoc(doc(db, "feed_posts", target.id));
        pushToast("Deleted", "Announcement removed.", "success");
      } else {
        await deleteDoc(doc(db, "school_events", target.id));
        pushToast("Deleted", "Event removed successfully.", "success");
      }
    } catch {
      pushToast("Error", `Failed to delete ${target.kind === "post" ? "announcement" : "event"}.`, "error");
    }
  };

  const filteredPosts = announcements.filter((p) => {
    const q = searchPost.toLowerCase().trim();
    if (!q) return true;
    return (
      (p.title || "").toLowerCase().includes(q) ||
      (p.content || "").toLowerCase().includes(q) ||
      (p.targetRole || "").toLowerCase().includes(q) ||
      (p.category || "").toLowerCase().includes(q)
    );
  });

  const filteredEvents = events.filter((e) => {
    const q = searchEvent.toLowerCase().trim();
    if (!q) return true;
    return (
      (e.title || "").toLowerCase().includes(q) ||
      (e.location || "").toLowerCase().includes(q) ||
      (e.type || "").toLowerCase().includes(q) ||
      (e.targetAudience || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Broadcasts & Event Scheduling"
        subtitle="Publish role-targeted circulars and schedule campus assemblies, webinars, and reunions."
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handleOpenPostModal()} className="btn-primary h-9 px-3.5 text-xs">
              <Plus size={15} /> New Announcement
            </button>
            <button type="button" onClick={() => handleOpenEventModal()} className="btn-secondary h-9 px-3.5 text-xs">
              <CalendarDays size={15} /> Schedule Event
            </button>
          </div>
        }
      />

      {/* Segmented Tabs */}
      <div className="bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200/80 dark:border-slate-800 grid grid-cols-2 gap-1 max-w-xl">
        <button
          type="button"
          onClick={() => setActiveTab("announcements")}
          className={`h-9 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            activeTab === "announcements"
              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          }`}
        >
          <Megaphone size={15} /> Announcements ({announcements.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("events")}
          className={`h-9 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            activeTab === "events"
              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          }`}
        >
          <CalendarDays size={15} /> Events &amp; Meetups ({events.length})
        </button>
      </div>

      {/* 1. ANNOUNCEMENTS TAB */}
      {activeTab === "announcements" && (
        <div className="surface-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Active Campus Circulars</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Targeted notices displayed across student, staff, and alumni portals
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                aria-label="Search circulars"
                value={searchPost}
                onChange={(e) => setSearchPost(e.target.value)}
                placeholder="Search circulars..."
                className="control-input pl-9 h-9 text-xs"
              />
            </div>
          </div>

          {loadingAnnouncements ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ) : filteredPosts.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No announcements found"
              description="Click 'New Announcement' above to publish school-wide or role-specific circulars."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPosts.map((post) => (
                <div
                  key={post.id}
                  className="p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          tone={
                            post.priority === "Urgent Alert"
                              ? "rose"
                              : post.priority === "High Priority"
                              ? "amber"
                              : "indigo"
                          }
                        >
                          {post.priority || "Normal"}
                        </StatusBadge>
                        <StatusBadge tone="slate">
                          {post.targetRole === "all" ? "Everyone" : `${post.targetRole}s`}
                        </StatusBadge>
                        {post.category && <StatusBadge tone="sky">{post.category}</StatusBadge>}
                      </div>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                        {formatRelativeTime(post.timestamp)}
                      </span>
                    </div>

                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{post.title}</h4>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap mt-1.5">
                      {post.content}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">By {post.author}</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenPostModal(post)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors"
                        title="Edit Announcement"
                        aria-label={`Edit ${post.title}`}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ kind: "post", id: post.id, title: post.title })}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                        title="Delete Announcement"
                        aria-label={`Delete ${post.title}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. EVENTS TAB */}
      {activeTab === "events" && (
        <div className="surface-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Scheduled Campus Meetups &amp; Events</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Synchronized across Alumni, Student, and Operations portals
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                aria-label="Search events or locations"
                value={searchEvent}
                onChange={(e) => setSearchEvent(e.target.value)}
                placeholder="Search events or locations..."
                className="control-input pl-9 h-9 text-xs"
              />
            </div>
          </div>

          {loadingEvents ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ) : filteredEvents.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No scheduled events"
              description="Click 'Schedule Event' above to add a reunion, webinar, or school function."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge tone="indigo">{ev.type}</StatusBadge>
                      <StatusBadge tone="slate">Target: {ev.targetAudience}</StatusBadge>
                      <StatusBadge
                        tone={ev.status === "Upcoming" ? "emerald" : ev.status === "In Progress" ? "sky" : "slate"}
                        dot
                      >
                        {ev.status}
                      </StatusBadge>
                    </div>

                    <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">{ev.title}</h4>

                    <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-2">
                        <Clock size={14} className="text-indigo-500 shrink-0" />
                        <span className="tabular-nums">{formatDate(ev.dateStr)} &bull; {ev.timeStr}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin size={14} className="text-amber-500 shrink-0" />
                        <span className="truncate">{ev.location}</span>
                      </div>
                      {ev.meetLink && (
                        <div className="flex items-center gap-2">
                          <Globe size={14} className="text-sky-500 shrink-0" />
                          <a href={ev.meetLink} target="_blank" rel="noreferrer" className="text-indigo-600 dark:text-indigo-400 hover:underline truncate">
                            {ev.meetLink}
                          </a>
                        </div>
                      )}
                    </div>

                    {ev.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200/70 dark:border-slate-800">
                        {ev.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Created by {ev.createdBy}</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEventModal(ev)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors"
                        title="Edit Event"
                        aria-label={`Edit ${ev.title}`}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ kind: "event", id: ev.id, title: ev.title })}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                        title="Delete Event"
                        aria-label={`Delete ${ev.title}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: ANNOUNCEMENT */}
      <ModalShell
        open={showPostModal}
        onClose={() => setShowPostModal(false)}
        title={editingPostId ? "Edit Announcement" : "Publish Announcement"}
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Megaphone size={17} />
          </div>
        }
      >
        <form id={`${baseId}-post-form`} onSubmit={handleSavePost} className="space-y-4">
          <div>
            <label htmlFor={`${baseId}-post-title`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Circular Title
            </label>
            <input
              id={`${baseId}-post-title`}
              type="text"
              placeholder="e.g. Annual Sports Day 2026 Registration Open"
              value={postForm.title}
              onChange={(e) => setPostForm({ ...postForm, title: e.target.value })}
              className="control-input"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor={`${baseId}-post-role`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Audience
              </label>
              <select
                id={`${baseId}-post-role`}
                value={postForm.targetRole}
                onChange={(e) => setPostForm({ ...postForm, targetRole: e.target.value })}
                className="control-input text-xs"
              >
                {TARGET_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`${baseId}-post-prio`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Priority
              </label>
              <select
                id={`${baseId}-post-prio`}
                value={postForm.priority}
                onChange={(e) => setPostForm({ ...postForm, priority: e.target.value })}
                className="control-input text-xs"
              >
                <option value="Normal">Normal</option>
                <option value="High Priority">High Priority</option>
                <option value="Urgent Alert">Urgent Alert</option>
              </select>
            </div>
            <div>
              <label htmlFor={`${baseId}-post-cat`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Category
              </label>
              <select
                id={`${baseId}-post-cat`}
                value={postForm.category}
                onChange={(e) => setPostForm({ ...postForm, category: e.target.value })}
                className="control-input text-xs"
              >
                <option value="General Notice">General Notice</option>
                <option value="Academic & Exam">Academic / Exam</option>
                <option value="Holiday & Campus">Holiday / Campus</option>
                <option value="Alumni & Meetup">Alumni / Meetup</option>
                <option value="Event Logistics">Event Logistics</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={`${baseId}-post-body`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Announcement Message
            </label>
            <textarea
              id={`${baseId}-post-body`}
              rows={5}
              placeholder="Type the detailed circular message here..."
              value={postForm.content}
              onChange={(e) => setPostForm({ ...postForm, content: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 resize-none"
              required
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setShowPostModal(false)} className="btn-secondary h-9 px-4 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={savingPost} className="btn-primary h-9 px-4 text-xs">
              {savingPost && <Loader2 size={14} className="animate-spin" />}
              {savingPost ? "Publishing..." : editingPostId ? "Save Changes" : "Broadcast Circular"}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* MODAL 2: SCHEDULE EVENT */}
      <ModalShell
        open={showEventModal}
        onClose={() => setShowEventModal(false)}
        title={editingEventId ? "Edit Event / Meetup" : "Schedule Campus Event"}
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <CalendarDays size={17} />
          </div>
        }
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div>
            <label htmlFor={`${baseId}-ev-title`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Event / Meetup Title
            </label>
            <input
              id={`${baseId}-ev-title`}
              type="text"
              placeholder="e.g. Annual Silver Jubilee Alumni Reunion 2026"
              value={eventForm.title}
              onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
              className="control-input"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${baseId}-ev-type`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Classification
              </label>
              <select
                id={`${baseId}-ev-type`}
                value={eventForm.type}
                onChange={(e) => setEventForm({ ...eventForm, type: e.target.value })}
                className="control-input text-xs"
              >
                {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`${baseId}-ev-target`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target Dashboard
              </label>
              <select
                id={`${baseId}-ev-target`}
                value={eventForm.targetAudience}
                onChange={(e) => setEventForm({ ...eventForm, targetAudience: e.target.value })}
                className="control-input text-xs"
              >
                <option value="alumni">Alumni Portal</option>
                <option value="student">Student Portal</option>
                <option value="staff">Teaching Staff</option>
                <option value="non_teaching">Non-Teaching Operations</option>
                <option value="all">All Dashboards</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${baseId}-ev-date`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Scheduled Date
              </label>
              <input
                id={`${baseId}-ev-date`}
                type="date"
                value={eventForm.dateStr}
                onChange={(e) => setEventForm({ ...eventForm, dateStr: e.target.value })}
                className="control-input"
                required
              />
            </div>
            <div>
              <label htmlFor={`${baseId}-ev-time`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Scheduled Time
              </label>
              <input
                id={`${baseId}-ev-time`}
                type="text"
                placeholder="e.g. 05:00 PM IST"
                value={eventForm.timeStr}
                onChange={(e) => setEventForm({ ...eventForm, timeStr: e.target.value })}
                className="control-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${baseId}-ev-loc`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Physical Venue / Location
            </label>
            <input
              id={`${baseId}-ev-loc`}
              type="text"
              placeholder="e.g. Main Auditorium, Chiplun"
              value={eventForm.location}
              onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
              className="control-input"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-ev-link`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Online Video Link (Optional)
            </label>
            <input
              id={`${baseId}-ev-link`}
              type="url"
              placeholder="https://meet.google.com/..."
              value={eventForm.meetLink}
              onChange={(e) => setEventForm({ ...eventForm, meetLink: e.target.value })}
              className="control-input"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-ev-desc`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Description &amp; Guidelines
            </label>
            <textarea
              id={`${baseId}-ev-desc`}
              rows={3}
              placeholder="Instructions for attendees..."
              value={eventForm.description}
              onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 resize-none"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-ev-status`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Status
            </label>
            <select
              id={`${baseId}-ev-status`}
              value={eventForm.status}
              onChange={(e) => setEventForm({ ...eventForm, status: e.target.value })}
              className="control-input"
            >
              <option value="Upcoming">Upcoming</option>
              <option value="In Progress">In Progress / Today</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setShowEventModal(false)} className="btn-secondary h-9 px-4 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={savingEvent} className="btn-primary h-9 px-4 text-xs">
              {savingEvent && <Loader2 size={14} className="animate-spin" />}
              {savingEvent ? "Scheduling..." : editingEventId ? "Update Event" : "Schedule Event"}
            </button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete?.kind === "post" ? "Delete announcement?" : "Delete scheduled event?"}
        description={confirmDelete ? `Permanently delete "${confirmDelete.title}"? This action cannot be undone.` : ""}
        confirmLabel="Delete"
        tone="rose"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={executeConfirmDelete}
      />
    </div>
  );
}
