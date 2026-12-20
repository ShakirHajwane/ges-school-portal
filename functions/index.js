/**
 * G.E.S. School Portal — Cloud Functions
 * ---------------------------------------------------------------------------
 * Trusted backend functions: payment processing, storage cleanup,
 * automated database triggers, proxy stand-down sync, and Gemini AI proxy.
 */

const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentCreated, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");
const { setGlobalOptions } = require("firebase-functions/v2");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { getStorage } = require("firebase-admin/storage");
const Razorpay = require("razorpay");
const crypto = require("crypto");

initializeApp();
const db = getFirestore();

setGlobalOptions({ region: "asia-south1", maxInstances: 10 });

const RAZORPAY_KEY_ID = defineSecret("RAZORPAY_KEY_ID");
const RAZORPAY_KEY_SECRET = defineSecret("RAZORPAY_KEY_SECRET");
const RAZORPAY_WEBHOOK_SECRET = defineSecret("RAZORPAY_WEBHOOK_SECRET");
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

const DEFAULT_TERM_FEE = 45000;
const DEFAULT_ROLL_STRENGTH = 40;

// ---------------------------------------------------------------------------
// Helpers (Unified with 'notices' collection used by frontend NotificationBell)
// ---------------------------------------------------------------------------

function requireAuth(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in and try again.");
  return request.auth.uid;
}

async function getProfile(uid) {
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) {
    throw new HttpsError("failed-precondition", "No account profile found. Contact the school office.");
  }
  return snap.data();
}

function requireRole(profile, ...roles) {
  if (!roles.includes(profile.role)) {
    throw new HttpsError("permission-denied", "You don't have permission to do that.");
  }
}

async function notify(toUid, payload) {
  await db.collection("notices").add({
    recipientId: toUid,
    read: false,
    timestamp: FieldValue.serverTimestamp(),
    ...payload,
  });
}

async function notifyMany(uids, payload) {
  const unique = [...new Set(uids)].filter(Boolean);
  const chunks = [];
  for (let i = 0; i < unique.length; i += 400) chunks.push(unique.slice(i, i + 400));
  for (const chunk of chunks) {
    const batch = db.batch();
    for (const uid of chunk) {
      const ref = db.collection("notices").doc();
      batch.set(ref, { 
        recipientId: uid, 
        read: false, 
        timestamp: FieldValue.serverTimestamp(), 
        ...payload 
      });
    }
    await batch.commit();
  }
}

async function staffUidsForClass(classId) {
  const snap = await db.collection("users").where("role", "==", "staff").where("classAssigned", "==", classId).get();
  return snap.docs.map((d) => d.id);
}

// ---------------------------------------------------------------------------
// Account Provisioning & Management (Admin Only)
// ---------------------------------------------------------------------------

exports.createUserAccount = onCall(async (request) => {
  const uid = requireAuth(request);
  const requester = await getProfile(uid);
  requireRole(requester, "admin");

  const { email, password, name, role, classAssigned, rollNo, phone, status } = request.data || {};
  if (!email || !password || !name || !role) {
    throw new HttpsError("invalid-argument", "Name, email, password, and role are required.");
  }

  let userRecord;
  try {
    userRecord = await getAuth().createUser({ email, password, displayName: name });
  } catch (err) {
    if (err.code === "auth/email-already-exists") throw new HttpsError("already-exists", "An account with that email already exists.");
    throw new HttpsError("internal", err.message);
  }

  const profileDoc = {
    name,
    role,
    email,
    status: status || "active",
    classAssigned: classAssigned || null,
    rollNo: role === "student" ? Number(rollNo) : null,
    phone: phone || null,
    feeStatus: role === "student" ? "Pending" : null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: uid,
    active: true,
  };

  await db.collection("users").doc(userRecord.uid).set(profileDoc);

  if (role === "student") {
    await db.collection("student_profiles").doc(userRecord.uid).set(
      { classAssigned: classAssigned || null, rollNo: Number(rollNo), name },
      { merge: true }
    );
  }

  return { uid: userRecord.uid };
});

exports.bulkCreateUsers = onCall(async (request) => {
  const uid = requireAuth(request);
  const requester = await getProfile(uid);
  requireRole(requester, "admin");

  const { users } = request.data || {};
  if (!Array.isArray(users)) throw new HttpsError("invalid-argument", "Expected an array of users.");

  const results = { success: 0, failed: 0, errors: [] };

  for (const u of users) {
    try {
      const userRecord = await getAuth().createUser({
        email: u.email,
        password: "khadeeja@123",
        displayName: u.name
      });

      const profileDoc = {
        name: u.name,
        role: u.role,
        email: u.email,
        status: u.status || "active",
        classAssigned: u.classAssigned || null,
        rollNo: u.role === "student" ? Number(u.rollNo) : null,
        grNo: u.grNo || "",
        gender: u.gender || "",
        dob: u.dob || "",
        feeStatus: u.role === "student" ? "Pending" : null,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: uid,
        active: true,
      };

      await db.collection("users").doc(userRecord.uid).set(profileDoc);

      if (u.role === "student") {
        await db.collection("student_profiles").doc(userRecord.uid).set(
          {
            classAssigned: u.classAssigned || null,
            rollNo: Number(u.rollNo),
            name: u.name,
            grNo: u.grNo || "",
            gender: u.gender || "",
            dob: u.dob || "",
          },
          { merge: true }
        );
      }
      results.success++;
    } catch (err) {
      results.failed++;
      results.errors.push(`Row [${u.name}]: ${err.message}`);
    }
  }
  return results;
});

exports.adminResetPassword = onCall(async (request) => {
  const uid = requireAuth(request);
  const requester = await getProfile(uid);
  requireRole(requester, "admin");

  const { targetUid } = request.data || {};
  if (!targetUid) throw new HttpsError("invalid-argument", "Target UID required.");

  try {
    await getAuth().updateUser(targetUid, { password: "khadeeja@123" });
    return { success: true };
  } catch (err) {
    throw new HttpsError("internal", err.message);
  }
});

exports.adminUpdateUserRole = onCall(async (request) => {
  const uid = requireAuth(request);
  const requester = await getProfile(uid);
  requireRole(requester, "admin");

  const { targetUid, role, classAssigned, rollNo } = request.data || {};
  if (!targetUid || !role) throw new HttpsError("invalid-argument", "Missing required fields.");

  await db.collection("users").doc(targetUid).update({
    role,
    classAssigned: classAssigned || null,
    rollNo: role === "student" ? Number(rollNo) : null
  });

  if (role === "student") {
    await db.collection("student_profiles").doc(targetUid).set(
      { classAssigned: classAssigned || null, rollNo: Number(rollNo) },
      { merge: true }
    );
  }
  return { success: true };
});

exports.adminDeleteUserAccount = onCall(async (request) => {
  const uid = requireAuth(request);
  const requester = await getProfile(uid);
  requireRole(requester, "admin");

  const { targetUid } = request.data || {};
  if (!targetUid) {
    throw new HttpsError("invalid-argument", "Target UID is required.");
  }

  try {
    try {
      await getAuth().deleteUser(targetUid);
    } catch (authErr) {
      if (authErr.code !== "auth/user-not-found") {
        throw authErr;
      }
    }

    const batch = db.batch();
    batch.delete(db.collection("users").doc(targetUid));
    batch.delete(db.collection("student_profiles").doc(targetUid));
    batch.delete(db.collection("alumni_profiles").doc(targetUid));
    await batch.commit();

    try {
      const bucket = getStorage().bucket();
      await bucket.deleteFiles({ prefix: `avatars/${targetUid}/` });
    } catch (storageErr) {
      console.warn("Storage files cleanup warning:", storageErr.message);
    }

    return { success: true, message: "User credentials, database profiles, and storage files removed successfully." };
  } catch (err) {
    console.error("Admin user deletion error:", err);
    throw new HttpsError("internal", err.message || "Failed to delete user account.");
  }
});

exports.deactivateUserAccount = onCall(async (request) => {
  const uid = requireAuth(request);
  const requester = await getProfile(uid);
  requireRole(requester, "admin");

  const targetUid = request.data?.uid;
  if (!targetUid) throw new HttpsError("invalid-argument", "uid is required.");

  await getAuth().updateUser(targetUid, { disabled: true });
  await db.collection("users").doc(targetUid).update({ active: false });
  return { success: true };
});

// ---------------------------------------------------------------------------
// Razorpay — Order Creation + Signature Verification & Global Fee Status Sync
// ---------------------------------------------------------------------------

exports.createRazorpayOrder = onCall(
  { secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET] },
  async (request) => {
    const uid = requireAuth(request);
    const profile = await getProfile(uid);
    requireRole(profile, "student");

    const termId = request.data?.termId;
    if (!termId || typeof termId !== "string") {
      throw new HttpsError("invalid-argument", "termId is required.");
    }

    const txId = `${uid}_${termId}`;
    const txRef = db.collection("fee_transactions").doc(txId);
    const existing = await txRef.get();
    if (existing.exists && existing.data().status === "Paid") {
      throw new HttpsError("already-exists", "This term is already paid in full.");
    }

    const feeSnap = await db.collection("fee_structure").doc(profile.classAssigned).get();
    const feeData = feeSnap.exists ? feeSnap.data() : null;
    const amount = feeData?.amount ?? DEFAULT_TERM_FEE;
    const termLabel = feeData?.term ?? termId;

    const razorpay = new Razorpay({
      key_id: RAZORPAY_KEY_ID.value(),
      key_secret: RAZORPAY_KEY_SECRET.value(),
    });

    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100), 
      currency: "INR",
      receipt: txId,
      notes: { studentUid: uid, studentName: profile.name, class: profile.classAssigned, rollNo: String(profile.rollNo ?? ""), termId },
    });

    await txRef.set(
      { studentUid: uid, studentName: profile.name, rollNo: profile.rollNo ?? null, class: profile.classAssigned, termId, termLabel, amount, status: "Pending", razorpayOrderId: order.id, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );

    return { orderId: order.id, amount: order.amount, currency: order.currency, keyId: RAZORPAY_KEY_ID.value(), studentName: profile.name, termLabel };
  }
);

exports.verifyRazorpayPayment = onCall(
  { secrets: [RAZORPAY_KEY_SECRET] },
  async (request) => {
    const uid = requireAuth(request);
    const { orderId, paymentId, signature } = request.data || {};
    if (!orderId || !paymentId || !signature) throw new HttpsError("invalid-argument", "Missing details.");

    const expected = crypto.createHmac("sha256", RAZORPAY_KEY_SECRET.value()).update(`${orderId}|${paymentId}`).digest("hex");
    if (expected !== signature) throw new HttpsError("permission-denied", "Payment signature failed.");

    const txQuery = await db.collection("fee_transactions").where("razorpayOrderId", "==", orderId).limit(1).get();
    if (txQuery.empty) throw new HttpsError("not-found", "No matching transaction.");

    const txDoc = txQuery.docs[0];
    if (txDoc.data().studentUid !== uid) throw new HttpsError("permission-denied", "Transaction does not belong to you.");
    if (txDoc.data().status === "Paid") return { success: true, receiptId: txDoc.data().receiptId };

    const receiptId = `GES-${Date.now().toString(36).toUpperCase()}`;
    await txDoc.ref.update({
      status: "Paid", 
      razorpayPaymentId: paymentId, 
      razorpaySignature: signature, 
      receiptId, 
      paidAt: FieldValue.serverTimestamp(), 
      confirmedBy: "client",
    });

    await db.collection("users").doc(uid).update({ feeStatus: "Paid" });

    await notify(uid, {
      type: "fee", 
      title: "Payment received", 
      message: `Your payment of ₹${txDoc.data().amount.toLocaleString("en-IN")} was received. Receipt ${receiptId}.`, 
      class: txDoc.data().class,
    });

    return { success: true, receiptId };
  }
);

exports.razorpayWebhook = onRequest(
  { secrets: [RAZORPAY_WEBHOOK_SECRET] },
  async (req, res) => {
    const signature = req.headers["x-razorpay-signature"];
    if (!signature) return res.status(400).send("Missing signature");

    const expected = crypto.createHmac("sha256", RAZORPAY_WEBHOOK_SECRET.value()).update(req.rawBody).digest("hex");
    if (signature !== expected) return res.status(400).send("Invalid signature");

    const event = req.body;
    if (event.event === "payment.captured") {
      const payment = event.payload.payment.entity;
      const txQuery = await db.collection("fee_transactions").where("razorpayOrderId", "==", payment.order_id).limit(1).get();

      if (!txQuery.empty) {
        const txDoc = txQuery.docs[0];
        if (txDoc.data().status !== "Paid") {
          const receiptId = `GES-${Date.now().toString(36).toUpperCase()}`;
          await txDoc.ref.update({
            status: "Paid", 
            razorpayPaymentId: payment.id, 
            receiptId, 
            paidAt: FieldValue.serverTimestamp(), 
            confirmedBy: "webhook",
          });

          await db.collection("users").doc(txDoc.data().studentUid).update({ feeStatus: "Paid" });

          await notify(txDoc.data().studentUid, {
            type: "fee", 
            title: "Payment received", 
            message: `Your payment of ₹${txDoc.data().amount.toLocaleString("en-IN")} was received. Receipt ${receiptId}.`, 
            class: txDoc.data().class,
          });
        }
      }
    }
    res.status(200).send("ok");
  }
);

exports.remindPendingFees = onCall(async (request) => {
  const uid = requireAuth(request);
  const requester = await getProfile(uid);
  requireRole(requester, "admin", "staff");

  const classId = request.data?.classId;
  if (!classId) throw new HttpsError("invalid-argument", "classId is required.");
  if (requester.role === "staff" && requester.classAssigned !== classId) throw new HttpsError("permission-denied", "You can only remind your own class.");

  const studentsSnap = await db.collection("users").where("role", "==", "student").where("classAssigned", "==", classId).get();
  const pendingUids = [];
  for (const doc of studentsSnap.docs) {
    const txSnap = await db.collection("fee_transactions").where("studentUid", "==", doc.id).where("status", "==", "Paid").limit(1).get();
    if (txSnap.empty) pendingUids.push(doc.id);
  }

  if (pendingUids.length === 0) return { remindedCount: 0 };
  await notifyMany(pendingUids, { 
    type: "fee", 
    title: "Fee payment reminder", 
    message: "This term's fee payment is pending. Please pay via the Fee Portal.", 
    class: classId 
  });
  return { remindedCount: pendingUids.length };
});

exports.flagMonthlyDefaulters = onCall(async (request) => {
  const uid = requireAuth(request);
  const requester = await getProfile(uid);
  requireRole(requester, "admin", "staff");

  const { classId, month } = request.data || {};
  if (!classId || !month) throw new HttpsError("invalid-argument", "classId and month are required.");
  if (requester.role === "staff" && requester.classAssigned !== classId) throw new HttpsError("permission-denied", "Only your own class.");

  const logsSnap = await db.collection("attendance_logs").where("class", "==", classId).get();
  const monthLogs = logsSnap.docs.map((d) => d.data()).filter((l) => l.date?.startsWith(month));
  const totalDays = monthLogs.length;
  if (totalDays === 0) return { flaggedCount: 0 };

  const metaSnap = await db.collection("class_meta").doc(classId).get();
  const strength = metaSnap.exists ? metaSnap.data().strength || DEFAULT_ROLL_STRENGTH : DEFAULT_ROLL_STRENGTH;

  const studentsSnap = await db.collection("users").where("role", "==", "student").where("classAssigned", "==", classId).get();
  const rollToUid = {};
  studentsSnap.docs.forEach((d) => (rollToUid[d.data().rollNo] = d.id));

  let flagged = 0;
  for (let roll = 1; roll <= strength; roll++) {
    const presentDays = monthLogs.filter((l) => l.present_students?.includes(roll)).length;
    const percent = Math.round((presentDays / totalDays) * 100);
    if (percent >= 75) continue;

    const studentUid = rollToUid[roll];
    const alertId = `${classId.replace(/\s+/g, "")}_Roll${roll}_${month}`;
    const alertRef = db.collection("defaulter_alerts").doc(alertId);
    const already = await alertRef.get();
    if (already.exists) continue;

    await alertRef.set({
      class: classId, rollNo: roll, studentUid: studentUid || null, month, percent, presentDays, totalDays, flaggedBy: uid, createdAt: FieldValue.serverTimestamp(),
    });
    flagged++;
  }
  return { flaggedCount: flagged };
});

// ---------------------------------------------------------------------------
// Secure Gemini AI Cloud Function Proxy (Fixed v1beta & Model List)
// ---------------------------------------------------------------------------
exports.askITGeminiAssistant = onCall(
  { secrets: [GEMINI_API_KEY] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "User must be authenticated.");
    }

    const { contents, systemInstruction } = request.data || {};
    const apiKey = GEMINI_API_KEY.value();

    const modelsToTry = [
      "gemini-2.5-flash",
      "gemini-2.0-flash",
      "gemini-1.5-flash"
    ];

    let lastErrorMessage = "All models currently unavailable.";

    for (const modelName of modelsToTry) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents,
              systemInstruction,
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 2048
              }
            })
          }
        );

        const responseText = await response.text();
        let json;
        try {
          json = JSON.parse(responseText);
        } catch (e) {
          continue;
        }

        if (!response.ok) {
          const errMsg = json.error?.message || `Status ${response.status}`;
          lastErrorMessage = errMsg;
          continue;
        }

        const replyText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (replyText) {
          return { reply: replyText };
        }
      } catch (err) {
        lastErrorMessage = err.message;
        console.warn(`Model ${modelName} fallback triggered:`, err.message);
      }
    }

    throw new HttpsError("resource-exhausted", `Gemini assistant unavailable (${lastErrorMessage}). Please try again in a moment.`);
  }
);

// ---------------------------------------------------------------------------
// Firestore Triggers (Writing to 'notices' & Proxy Stand-Down Sync)
// ---------------------------------------------------------------------------

exports.onTeacherAttendanceWritten = onDocumentWritten("teacher_attendance/{attId}", async (event) => {
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.exists ? event.data.after.data() : null;
  if (!after || !after.teacherUid || !after.dateStr) return;

  const teacherUid = after.teacherUid;
  const dateStr = after.dateStr;

  // If a teacher was previously Absent and is now marked Present or Late,
  // automatically stand down any uncompleted proxies for them on that date.
  // (All proxy creation is strictly controlled by Admin in AdminTeacherOversight.jsx)
  if (before && before.status === "Absent" && (after.status === "Present" || after.status === "Late")) {
    const existingSnap = await db.collection("proxy_assignments")
      .where("dateStr", "==", dateStr)
      .where("absentTeacherUid", "==", teacherUid)
      .get();

    if (!existingSnap.empty) {
      const batch = db.batch();
      existingSnap.forEach((docSnap) => {
        const p = docSnap.data();
        if (p.status !== "Completed") {
          batch.delete(docSnap.ref);
          if (p.proxyTeacherUid) {
            batch.set(db.collection("notices").doc(), {
              recipientId: p.proxyTeacherUid,
              recipientClass: p.className,
              title: `Proxy Stood Down: ${p.className} (P${p.periodNumber})`,
              message: `${p.absentTeacherName} is now marked present. Your substitute duty for ${p.className} (Lecture ${p.periodNumber}) has been cancelled.`,
              type: "info",
              read: false,
              timestamp: FieldValue.serverTimestamp(),
            });
          }
        }
      });
      await batch.commit();
    }
  }
});

exports.onAttendanceWritten = onDocumentWritten("attendance_logs/{logId}", async (event) => {
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.exists ? event.data.after.data() : null;
  if (!after) return;

  // If the frontend already sent initial notices (`clientNotified: true`), only notify changed rolls on edits
  if (!before && after.clientNotified) return;

  const beforeSet = new Set(before?.present_students || []);
  const afterSet = new Set(after.present_students || []);

  const studentsSnap = await db.collection("student_profiles").where("classAssigned", "==", after.class).get();

  const changedRolls = new Set();
  if (!before) {
    afterSet.forEach((r) => changedRolls.add(r));
    studentsSnap.docs.forEach((d) => changedRolls.add(Number(d.data().rollNo)));
  } else {
    studentsSnap.docs.forEach((d) => {
      const roll = Number(d.data().rollNo);
      if (beforeSet.has(roll) !== afterSet.has(roll)) changedRolls.add(roll);
    });
  }
  if (changedRolls.size === 0) return;

  const dateLabel = new Date(after.date).toLocaleDateString("en-GB");
  const batch = db.batch();
  studentsSnap.docs.forEach((d) => {
    const roll = Number(d.data().rollNo);
    if (!changedRolls.has(roll)) return;
    const isPresent = afterSet.has(roll);
    batch.set(db.collection("notices").doc(), {
      recipientId: d.id, 
      recipientClass: after.class,
      type: isPresent ? "attendance_present" : "attendance_absent",
      title: isPresent ? "Attendance Marked" : "Absent Today",
      message: `You were marked ${isPresent ? "PRESENT" : "ABSENT"} for ${dateLabel}.`,
      class: after.class, 
      read: false, 
      timestamp: FieldValue.serverTimestamp(),
    });
  });
  await batch.commit();
});

exports.onComplaintCreated = onDocumentCreated("complaints/{id}", async (event) => {
  const data = event.data.data();
  if (!data.studentUid) return;
  await notify(data.studentUid, { 
    type: "complaint", 
    title: "Official disciplinary notice", 
    message: `A disciplinary notice was issued by ${data.teacherName}. Open your dashboard.`, 
    class: data.class 
  });
});

exports.onDefaulterAlertCreated = onDocumentCreated("defaulter_alerts/{id}", async (event) => {
  const data = event.data.data();
  if (!data.studentUid) return;
  await notify(data.studentUid, { 
    type: "defaulter", 
    title: "Attendance warning", 
    message: `Your attendance for ${data.month} was ${data.percent}%. You've been marked as a defaulter.`, 
    class: data.class 
  });
});

exports.onFeedPostCreated = onDocumentCreated("feed_posts/{id}", async (event) => {
  const postData = event.data.data();
  const targetRole = postData?.targetRole || "all";
  const usersSnap = await db.collection("users").get();
  const targetUids = usersSnap.docs
    .filter((d) => {
      const u = d.data();
      if (u.status === "pending" || u.active === false) return false;
      return targetRole === "all" || u.role === targetRole;
    })
    .map((d) => d.id);

  await notifyMany(targetUids, { 
    type: "announcement", 
    title: "New announcement", 
    message: postData.title 
  });
});

exports.onChatMessageCreated = onDocumentCreated("chat_threads/{threadId}/messages/{messageId}", async (event) => {
  const { threadId } = event.params;
  const message = event.data.data();
  const threadRef = db.collection("chat_threads").doc(threadId);
  const threadSnap = await threadRef.get();
  if (!threadSnap.exists) return;
  const thread = threadSnap.data();

  const isFromStudent = message.senderRole === "student";
  const recipients = isFromStudent ? await staffUidsForClass(thread.class) : [thread.studentUid];

  await threadRef.update({
    lastMessage: message.text, 
    lastSenderRole: message.senderRole, 
    lastMessageAt: FieldValue.serverTimestamp(),
    ...(isFromStudent ? { unreadForStaff: FieldValue.increment(1) } : { unreadForStudent: FieldValue.increment(1) }),
  });

  await notifyMany(recipients, { 
    type: "chat", 
    title: `New message from ${message.senderName}`, 
    message: message.text.length > 120 ? `${message.text.slice(0, 117)}...` : message.text, 
    class: thread.class, 
    threadId 
  });
});