# G.E.S. Academic Portal (`ges-school-portal`)

School management and academic portal for **Gowalkot Education Society** built with **React 18**, **Vite 5**, **Tailwind CSS 3**, and **Firebase** (Auth, Firestore, Storage, Hosting, and Cloud Functions).

## Features

- **5 Role-Based Portals:** Student, Teaching Staff (Homeroom & Subject Specialist), Admin, Alumni, and Non-Teaching Operations.
- **Interactive Class Timetable:** Weekly Grid and Daily Focus views, Roman standard switcher (`I`–`X`), Today's Agenda ribbon, curated color-coded subject cards, double-period badges, live proxy indicators, printable view, and admin slot editing.
- **Attendance & Oversight:** One-tap P/A/L attendance register, proxy substitution engine, monthly PDF (`jspdf` / `jspdf-autotable`) and Excel (`xlsx`) report exports, and staff oversight dashboard.
- **Communication & Resources:** Teacher–student chat, announcements/events timeline, offline-cached E-Library (IndexedDB), I.T. lab practical tracker, and AI assistant via Cloud Functions.
- **Theme Support:** Light and dark mode (`darkMode: 'class'`) with OS theme sync.

## Tech Stack

- **Frontend:** React 18, Vite 5, Tailwind CSS 3, `lucide-react`
- **Backend:** Firebase Web SDK v11, Firestore (with multi-tab persistent cache), Firebase Auth, Cloud Storage, Cloud Functions (Node.js 20, `asia-south1`)
- **Exports:** `jspdf`, `jspdf-autotable`, `xlsx`

## Prerequisites

- **Node.js 20** (matches `functions/package.json` `engines.node`) and **npm**
- A **Firebase project** with **Authentication** (Email/Password), **Cloud Firestore**, and **Cloud Storage** enabled
- *(Optional)* **Firebase CLI** (`firebase-tools`) for deploying rules, indexes, Hosting, and Cloud Functions

## Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/ShakirHajwane/ges-school-portal.git
cd ges-school-portal
```

### 2. Install dependencies

```bash
npm install
```

To work on or deploy Cloud Functions as well:

```bash
npm --prefix functions install
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and add your Firebase Web App config values from the Firebase Console (**Project settings → General → Your apps**):

```bash
cp .env.example .env
```

Required variables:

| Variable | Description |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Firebase Web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Auth domain (`<project-id>.firebaseapp.com`) |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Cloud Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Cloud Messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase Web App ID |
| `VITE_FIREBASE_MEASUREMENT_ID` | Google Analytics measurement ID (optional) |

> **Never commit `.env`.** It is already excluded by `.gitignore`.

### 4. Run locally

```bash
npm run dev
```

Open the local URL printed by Vite (by default `http://localhost:5173/`).

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |

## Firebase Setup & Deployment (Optional)

Update `.firebaserc` (or run `npx firebase-tools use --add`) to point to your own Firebase project, then configure Firestore/Storage rules and indexes:

```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
```

### Cloud Functions (`asia-south1`, Node.js 20)

Cloud Functions in `functions/index.js` use Firebase Secret Manager (`defineSecret`) for:

- `GEMINI_API_KEY` — powers the I.T. AI Assistant callable function
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` — payment order creation, verification, and webhook handling

Set secrets and deploy functions:

```bash
npx firebase-tools functions:secrets:set GEMINI_API_KEY
npx firebase-tools deploy --only functions
```

To build and deploy Hosting:

```bash
npm run build
npx firebase-tools deploy --only hosting
```

## Feature Flags & Notes

- **Fees Module:** Controlled by `FEES_ENABLED` in `src/lib/features.js` (currently `false`). Enable it only after configuring Razorpay secrets and updating test configuration in `src/components/student/StudentFees.jsx` and `src/lib/razorpay.js`.
- **Storage CORS:** A starter `cors.json` is included in the repository root if you need to apply CORS rules to your Cloud Storage bucket.
- **First Admin / User Setup:** Authentication uses Firebase Email/Password, and role/profile records are read from Firestore `users` documents. Create your initial accounts and matching Firestore profile documents in your Firebase project.

## Project Structure

```text
├── functions/              # Firebase Cloud Functions (Node.js 20)
├── public/                 # Static assets (school crest)
├── src/
│   ├── components/
│   │   ├── admin/          # Oversight, user management, directory, timeline, financials
│   │   ├── alumni/         # Alumni network portal & setup
│   │   ├── chat/           # Student/teacher messaging
│   │   ├── non_teaching/   # Campus operations & maintenance tickets
│   │   ├── shared/         # Timetable, theme toggle, notifications, UI helpers
│   │   ├── student/        # Overview, attendance, E-Library, fees, profile
│   │   ├── teacher/        # Homeroom/subject overviews, attendance matrix, logs, IT tools
│   │   └── ui/             # Shared design-system primitives
│   ├── contexts/           # Auth, Theme, and Notification contexts
│   ├── lib/                # Timetable data, proxy engine, formatting, offline storage, flags
│   └── firebase.js         # Firebase SDK initialization
├── .env.example            # Placeholder client environment variables
├── firebase.json           # Hosting, Functions, Firestore, and Storage config
├── firestore.rules         # Firestore security rules
├── firestore.indexes.json  # Firestore composite indexes
└── storage.rules           # Cloud Storage security rules
```
