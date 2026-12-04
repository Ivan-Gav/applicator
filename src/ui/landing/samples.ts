/**
 * Invented data drawn in the landing page's illustrations. Pictures only:
 * nothing here is read from or written to the database.
 */
import type { ApplicationStatus } from "@/domain/application/model";
import type { DocumentType } from "@/domain/document/model";

export type SampleRow = {
  applied: string;
  company: string;
  city: string;
  status: ApplicationStatus;
  /** Days without a response; null when not waiting. */
  waiting: number | null;
};

export const sampleRows: readonly SampleRow[] = [
  { applied: "4 Nov", company: "Murtal Software", city: "Berlin", status: "applied", waiting: 6 },
  { applied: "2 Nov", company: "Quarzwerk", city: "Wien", status: "applied", waiting: 8 },
  {
    applied: "30 Oct",
    company: "Tessera Payments",
    city: "Berlin",
    status: "screening",
    waiting: 9,
  },
  {
    applied: "27 Oct",
    company: "Talweg Mobility",
    city: "München",
    status: "rejected",
    waiting: null,
  },
  {
    applied: "22 Oct",
    company: "Sternwarte Media",
    city: "Berlin",
    status: "interview",
    waiting: 1,
  },
  {
    applied: "19 Oct",
    company: "Lindgrün Health",
    city: "Hamburg",
    status: "applied",
    waiting: 23,
  },
  {
    applied: "15 Oct",
    company: "Fjord & Finch",
    city: "Berlin",
    status: "rejected",
    waiting: null,
  },
  { applied: "11 Oct", company: "Rheinbogen Bank", city: "Köln", status: "applied", waiting: 30 },
  { applied: "8 Oct", company: "Brightloom", city: "Berlin", status: "applied", waiting: 33 },
  {
    applied: "3 Oct",
    company: "Alpenrand Software",
    city: "Graz",
    status: "rejected",
    waiting: null,
  },
  { applied: "29 Sep", company: "Ostwind Labs", city: "Berlin", status: "applied", waiting: 41 },
  { applied: "24 Sep", company: "Taktwerk", city: "München", status: "screening", waiting: 28 },
];

/** What the search field of the list illustration holds, and the rows it finds. */
export const sampleSearch = {
  text: "berlin",
  city: "Berlin",
  matching: 19,
  total: 98,
  shownRows: 4,
  // The narrow picture is shorter.
  shownRowsNarrow: 3,
} as const;

export const sampleChips: readonly {
  status: ApplicationStatus | null;
  count: number;
  isOn: boolean;
  /** Whether the narrow picture, which has room for two, shows it. */
  isShownNarrow: boolean;
}[] = [
  { status: "interview", count: 5, isOn: true, isShownNarrow: true },
  { status: "applied", count: 35, isOn: false, isShownNarrow: false },
  // The "waiting long" chip.
  { status: null, count: 17, isOn: false, isShownNarrow: true },
];

export type SampleApplication = {
  company: string;
  position: string;
  status: ApplicationStatus;
  waiting: number;
  history: readonly { status: ApplicationStatus; date: string }[];
  contact: { name: string; role: string; email: string };
  /** `version` is null for a document with a single file. */
  documents: readonly { title: string; type: DocumentType; version: string | null }[];
};

export const sampleApplication: SampleApplication = {
  company: "Kestrel Robotics",
  position: "Frontend Engineer, Fleet Dashboard",
  status: "interview",
  waiting: 14,
  history: [
    { status: "applied", date: "14 Aug" },
    { status: "screening", date: "2 Sep" },
    { status: "interview", date: "9 Sep" },
    { status: "interview", date: "22 Sep" },
  ],
  contact: {
    name: "Elias Brandner",
    role: "VP Engineering",
    email: "elias@kestrel-robotics.example",
  },
  documents: [
    { title: "CV — English", type: "cv", version: "2026-08" },
    { title: "Anschreiben Kestrel Robotics", type: "cover_letter", version: null },
    { title: "Anlagen: Zeugnisse", type: "attachment_set", version: "2026-08" },
  ],
};

// Widths of the grey bars standing for the form's fields, in percent.
export const sampleFieldBars: readonly number[] = [40, 90, 70, 90, 55, 90, 80, 35];

export const sampleDashboard = {
  sent: 98,
  answered: 59,
  stalled: 17,
  // Per week, oldest first.
  overTime: {
    sent: [5, 9, 6, 11, 8, 3, 10, 7, 9, 6, 12, 5, 6, 1],
    rejections: [0, 2, 1, 4, 8, 2, 3, 5, 2, 3, 6, 5, 4, 2],
    interviews: [0, 0, 0, 2, 1, 3, 1, 2, 0, 3, 1, 0, 0, 0],
  },
  bySource: [
    { source: "LinkedIn", count: 34 },
    { source: "StepStone", count: 22 },
    { source: "Company careers page", count: 18 },
    { source: "Indeed", count: 11 },
  ],
} as const;
