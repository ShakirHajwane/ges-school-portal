export function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatDate(value, opts) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  return d.toLocaleDateString("en-GB", opts || { day: "2-digit", month: "short", year: "numeric" });
}

/** Accepts a Firestore Timestamp, a JS Date, an ISO string, or null (pending
 * serverTimestamp() before it round-trips from the server). */
export function formatRelativeTime(value) {
  if (!value) return "Just now";
  const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function getTimeGreeting() {
  const hour = new Date().getHours();
  
  // 5:00 AM to 11:59 AM
  if (hour >= 5 && hour < 12) return "Good morning";
  
  // 12:00 PM to 4:59 PM
  if (hour >= 12 && hour < 17) return "Good afternoon";
  
  // 5:00 PM to 8:59 PM
  if (hour >= 17 && hour < 21) return "Good evening";
  
  // 9:00 PM to 4:59 AM (Includes 12 AM / 0 hours)
  return "Good night";
}

export function getFirstName(fullName) {
  if (!fullName) return "";
  const parts = fullName.split(" ").filter(Boolean);
  
  if (parts.length === 0) return "";
  
  const firstPart = parts[0].toLowerCase();
  // If the name starts with a title, keep the title AND the first name!
  if (parts.length > 1 && ["mr", "mrs", "ms", "miss", "mr.", "mrs.", "ms.", "miss."].includes(firstPart)) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0];
}

/** Formats class labels without duplicating the word "Class" (e.g. "Class 4", "Nursery"). */
export function formatClassName(cls) {
  if (!cls) return "";
  const trimmed = String(cls).trim();
  if (!trimmed || trimmed === "None") return trimmed;
  if (/^(class|std|nursery|jr\.?\s*kg|sr\.?\s*kg)/i.test(trimmed)) return trimmed;
  return `Class ${trimmed}`;
}