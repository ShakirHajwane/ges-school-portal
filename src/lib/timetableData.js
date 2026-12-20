// C:\SchoolKEM\src\lib\timetableData.js

export const DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// Formal 9-period schedules strictly exist for Class 1 through Class 10
export const TIMETABLE_CLASSES = [
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10"
];

// Unified subjects selectable when assigning roaming specialist faculty across Class 1 to 10
export const CROSS_CLASS_SUBJECTS = [
  "Art",
  "P.E.",
  "English",
  "Eng",
  "Maths",
  "Science",
  "E.V.S.",
  "Marathi",
  "Hindi",
  "Urdu",
  "Islamic",
  "Robotics",
  "Library",
  "I.T.",
  "M.P.T.",
  "V.E.",
  "History / Civics (S.S.-I)",
  "Geography (S.S.-II)"
];

// Exact subjects taught per class across the entire school (Nursery through Class 10)
export const CLASS_SUBJECTS_MAP = {
  "Nursery": ["English", "Rhymes", "Art & Craft", "Play & Activity", "General Knowledge"],
  "Jr. Kindergarten (Star)": ["English", "Maths", "Rhymes", "Art & Craft", "EVS", "Activity"],
  "Jr. Kindergarten (Galaxy)": ["English", "Maths", "Rhymes", "Art & Craft", "EVS", "Activity"],
  "Sr. Kindergarten": ["English", "Maths", "EVS", "Art & Craft", "General Knowledge", "Urdu / Hindi"],
  "Class 1": ["Eng", "Maths", "E.V.S.", "Urdu", "Marathi", "Art", "P.E.", "Islamic", "Robotics", "Library", "I.T.", "V.E."],
  "Class 2": ["E.V.S.", "English", "Art", "Maths", "P.E.", "Marathi", "Robotics", "Islamic", "Library", "Urdu", "I.T.", "V.E."],
  "Class 3": ["Maths", "Marathi", "P.E.", "Islamic", "E.V.S.-I", "English", "Urdu", "Art", "Art II", "Robotics", "E.V.S.-II", "Library", "I.T.", "V.E."],
  "Class 4": ["Eng", "Maths", "Hindi", "Marathi", "E.V.S.-II", "Islamic", "E.V.S.-I", "Urdu", "P.E.", "I.T.", "Art", "Library", "Robotics", "V.E."],
  "Class 5": ["Marathi", "E.V.S.-I", "English", "E.V.S.-II", "Urdu", "Islamic", "Hindi", "P.E.", "Art", "Library", "M.P.T.", "Robotics", "Maths", "I.T.", "V.E."],
  "Class 6": ["Hindi", "Urdu", "History / Civics (S.S.-I)", "P.E.", "Science", "English", "Marathi", "Maths", "Art", "Geography (S.S.-II)", "I.T.", "Library", "V.E.", "M.P.T.", "Sci-pr", "Islamic", "Robotics"],
  "Class 7": ["Science", "English", "Islamic", "Marathi", "Hindi", "Geography (S.S.-II)", "Maths", "History / Civics (S.S.-I)", "Art", "Urdu", "Robotics", "P.E.", "Library", "V.E.", "M.P.T.", "I.T."],
  "Class 8": ["Eng", "Geography (S.S.-II)", "Islamic", "Hindi", "Art", "Maths", "History / Civics (S.S.-I)", "Marathi", "Science", "Urdu", "Robotics", "P.E.", "Library", "V.E.", "M.P.T.", "I.T."],
  "Class 9": ["Maths-1", "Sci-2", "History / Civics (S.S.-I)", "I.T.", "Urdu", "Geography (S.S.-II)", "Art", "Hindi", "Marathi", "Maths-2", "Eng", "Sci-1", "V.E.", "M.P.T.", "Islamic", "P.E."],
  "Class 10": ["Sci-2", "Marathi", "Maths-2", "Maths-1", "I.T.", "History / Civics (S.S.-I)", "Art", "Urdu", "Geography (S.S.-II)", "Eng", "P.E.", "Sci-1", "Hindi", "M.P.T.", "V.E.", "Islamic", "M.P."],
  "Class 1 to 10": CROSS_CLASS_SUBJECTS
};

// Normalized class name resolver
export function getSubjectsForClass(className) {
  if (!className) return [];
  if (className === "Class 1 to 10" || className === "All (Class 1 to 10)") {
    return CROSS_CLASS_SUBJECTS;
  }
  const normalized = className
    .replace("Class I", "Class 1")
    .replace("Class II", "Class 2")
    .replace("Class III", "Class 3")
    .replace("Class IV", "Class 4")
    .replace("Class V", "Class 5")
    .replace("Class VI", "Class 6")
    .replace("Class VII", "Class 7")
    .replace("Class VIII", "Class 8")
    .replace("Class IX", "Class 9")
    .replace("Class X", "Class 10");

  return CLASS_SUBJECTS_MAP[normalized] || CLASS_SUBJECTS_MAP[className] || CROSS_CLASS_SUBJECTS;
}

// Master schedules parsed directly from the official school charts
export const DEFAULT_CLASS_TIMETABLES = {
  "Class 1": {
    Monday: ["Eng", "Maths", "E.V.S.", "Maths", "Eng", "Urdu", "Islamic", "Robotics", "Robotics"],
    Tuesday: ["Eng", "I.T.", "Maths", "Marathi", "Art", "P.E.", "Eng", "E.V.S.", "Maths"],
    Wednesday: ["Eng", "Eng", "Urdu", "Maths", "Marathi", "Islamic", "P.E.", "Maths", "E.V.S."],
    Thursday: ["Eng", "Marathi", "Maths", "Eng", "E.V.S.", "Maths", "P.E.", "Art", "Library"],
    Friday: ["Eng", "E.V.S.", "Maths", "Maths", "Marathi", "Eng", "—", "—", "—"],
    Saturday: ["Eng", "Urdu", "E.V.S.", "Maths", "P.E.", "Art", "Marathi", "Maths", "Eng"]
  },
  "Class 2": {
    Monday: ["E.V.S.", "English", "Art", "English", "Maths", "P.E.", "Marathi", "Maths", "English"],
    Tuesday: ["E.V.S.", "Islamic", "English", "Maths", "Maths", "Robotics", "Robotics", "English", "Marathi"],
    Wednesday: ["E.V.S.", "Urdu", "I.T.", "English", "Art", "English", "Library", "Marathi", "Maths"],
    Thursday: ["E.V.S.", "P.E.", "English", "Marathi", "Maths", "Islamic", "English", "Maths", "Maths"],
    Friday: ["E.V.S.", "English", "P.E.", "English", "Maths", "Urdu", "—", "—", "—"],
    Saturday: ["E.V.S.", "Maths", "English", "Marathi", "Maths", "P.E.", "Urdu", "Art", "Maths"]
  },
  "Class 3": {
    Monday: ["Maths", "Marathi", "P.E.", "Islamic", "E.V.S.-I", "Maths", "English", "English", "E.V.S.-II"],
    Tuesday: ["Maths", "English", "Urdu", "E.V.S.-I", "English", "Marathi", "Art", "Maths", "E.V.S.-II"],
    Wednesday: ["Maths", "P.E.", "E.V.S.-I", "Marathi", "Robotics", "Robotics", "English", "E.V.S.-II", "English"],
    Thursday: ["Maths", "Maths", "Art", "Islamic", "English", "Marathi", "E.V.S.-I", "I.T.", "English"],
    Friday: ["Maths", "Urdu", "E.V.S.-I", "Marathi", "English", "Library", "—", "—", "—"],
    Saturday: ["Maths", "English", "Urdu", "Art II", "English", "E.V.S. II", "Maths", "P.E.", "E.V.S.-II"]
  },
  "Class 4": {
    Monday: ["Eng", "Maths", "Hindi", "Marathi", "E.V.S.-II", "Islamic", "Maths", "Marathi", "E.V.S.-I"],
    Tuesday: ["Eng", "Eng", "E.V.S.-I", "Maths", "Marathi", "E.V.S.-II", "Urdu", "P.E.", "Hindi"],
    Wednesday: ["Eng", "Marathi", "Hindi", "Maths", "Urdu", "E.V.S.-I", "Islamic", "I.T.", "Eng"],
    Thursday: ["Eng", "Maths", "Robotics", "Robotics", "E.V.S.-II", "Eng", "Urdu", "Maths", "Art"],
    Friday: ["Eng", "Urdu", "Maths", "Hindi", "Art", "E.V.S.-I", "—", "—", "—"],
    Saturday: ["Eng", "E.V.S.-II", "Marathi", "Maths", "E.V.S. II", "P.E.", "E.V.S.-I", "Eng", "Library"]
  },
  "Class 5": {
    Monday: ["Marathi", "E.V.S.-I", "English", "E.V.S.-II", "English", "Maths", "I.T.", "Maths", "Library"],
    Tuesday: ["Marathi", "E.V.S. I", "Art", "Urdu", "Islamic", "Hindi", "P.E.", "English", "E.V.S.-II"],
    Wednesday: ["Marathi", "E.V.S.-I", "Art", "Maths", "P.E.", "Hindi", "English", "Maths", "English"],
    Thursday: ["English", "Urdu", "E.V.S.-II", "English", "Marathi", "E.V.S.-II", "Islamic", "English", "Maths"],
    Friday: ["V.E.", "Marathi", "E.V.S.-I", "Robotics", "Robotics", "E.V.S.-II", "—", "—", "—"],
    Saturday: ["M.P.T.", "Marathi", "Urdu", "E.V.S.-I", "Maths", "Hindi", "E.V.S-II", "Maths", "English"]
  },
  "Class 6": {
    Monday: ["Hindi", "Urdu", "History / Civics (S.S.-I)", "P.E.", "Science", "English", "Marathi", "Maths", "Geography (S.S.-II)"],
    Tuesday: ["Marathi", "Art", "Maths", "English", "English", "Geography (S.S.-II)", "Marathi", "History / Civics (S.S.-I)", "I.T."],
    Wednesday: ["Hindi", "Urdu", "Maths", "Science", "History / Civics (S.S.-I)", "English", "History / Civics (S.S.-I)", "Marathi", "Library"],
    Thursday: ["Hindi", "Islamic", "Maths", "Science", "English", "P.E.", "Marathi", "Geography (S.S.-II)", "History / Civics (S.S.-I)"],
    Friday: ["V.E.", "Marathi", "Art", "Sci-pr", "Sci-pr", "Maths", "—", "—", "—"],
    Saturday: ["M.P.T.", "Urdu", "English", "Science", "Islamic", "Robotics", "Robotics", "English", "Maths"]
  },
  "Class 7": {
    Monday: ["Science", "English", "Islamic", "Marathi", "Hindi", "Geography (S.S.-II)", "Maths", "History / Civics (S.S.-I)", "Art"],
    Tuesday: ["Science", "Urdu", "Robotics", "Robotics", "P.E.", "English", "Maths", "Marathi", "History / Civics (S.S.-I)"],
    Wednesday: ["Geography (S.S.-II)", "English", "English", "Islamic", "Hindi", "Maths", "Marathi", "Science", "Science"],
    Thursday: ["Science", "English", "History / Civics (S.S.-I)", "Art", "Maths", "Marathi", "Library", "Urdu", "P.E."],
    Friday: ["V.E.", "Geography (S.S.-II)", "Maths", "Marathi", "Hindi", "English", "—", "—", "—"],
    Saturday: ["M.P.T.", "Science", "I.T.", "Maths", "English", "Urdu", "Marathi", "Geography (S.S.-II)", "History / Civics (S.S.-I)"]
  },
  "Class 8": {
    Monday: ["Eng", "Geography (S.S.-II)", "Islamic", "Hindi", "Art", "Maths", "History / Civics (S.S.-I)", "Marathi", "P.E."],
    Tuesday: ["Eng", "Eng", "Hindi", "Marathi", "Maths", "Science", "Science", "Geography (S.S.-II)", "Maths"],
    Wednesday: ["Eng", "Science", "History / Civics (S.S.-I)", "Islamic", "Marathi", "Geography (S.S.-II)", "Maths", "Art", "Urdu"],
    Thursday: ["Eng", "Science", "Marathi", "P.E.", "Urdu", "Robotics", "Robotics", "Library", "History / Civics (S.S.-I)"],
    Friday: ["V.E.", "Science", "Eng", "Maths", "Urdu", "Marathi", "—", "—", "—"],
    Saturday: ["M.P.T.", "Eng", "Maths", "Marathi", "History / Civics (S.S.-I)", "Geography (S.S.-II)", "Science", "I.T.", "Hindi"]
  },
  "Class 9": {
    Monday: ["Maths-1", "Sci-2", "History / Civics (S.S.-I)", "I.T.", "Urdu", "Geography (S.S.-II)", "Art", "Hindi", "Marathi"],
    Tuesday: ["Maths-1", "Sci-2", "Eng", "P.E.", "Marathi", "Urdu", "History / Civics (S.S.-I)", "Maths-2", "Geography (S.S.-II)"],
    Wednesday: ["Maths-1", "Eng", "Maths-2", "Marathi", "Sci-1", "Sci-1", "Eng", "Urdu", "Art"],
    Thursday: ["Maths-1", "Eng", "Eng", "Hindi", "History / Civics (S.S.-I)", "Sci-2", "Sci-2", "Marathi", "Urdu"],
    Friday: ["V.E.", "Eng", "Maths-2", "History / Civics (S.S.-I)", "P.E.", "Sci-1", "—", "—", "—"],
    Saturday: ["Maths-2", "Eng", "Marathi", "Islamic", "Marathi", "Sci-1", "I.T.", "Hindi", "Geography (S.S.-II)"]
  },
  "Class 10": {
    Monday: ["Sci-2", "Marathi", "Maths-2", "Maths-1", "I.T.", "Art", "Urdu", "History / Civics (S.S.-I)", "Hindi"],
    Tuesday: ["Sci-2", "Marathi", "Maths-2", "Hindi", "History / Civics (S.S.-I)", "Eng", "Eng", "Maths-1", "P.E."],
    Wednesday: ["History / Civics (S.S.-I)", "Marathi", "Eng", "Art", "Maths-1", "P.E.", "Sci-1", "Sci-1", "Geography (S.S.-II)"],
    Thursday: ["History / Civics (S.S.-I)", "Marathi", "Maths-2", "Urdu", "M.P.", "Sci-2", "Sci-2", "Eng", "Maths-1"],
    Friday: ["V.E.", "Geography (S.S.-II)", "Hindi", "Sci-1", "Marathi", "Eng", "—", "—", "—"],
    Saturday: ["M.P.T.", "Geography (S.S.-II)", "Sci-1", "Islamic", "Urdu", "Maths-2", "Eng", "Marathi", "I.T."]
  }
};