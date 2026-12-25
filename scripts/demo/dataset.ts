/**
 * What the demo account holds: half a year of a job search, dated back from
 * `now`. Every company, person and figure is invented; there are no contact
 * details and no links.
 */
import type { ApplicationStatus } from "@/domain/application/model";
import type {
  Dataset,
  DatasetApplication,
  DatasetAttachment,
  DatasetDocument,
} from "@/domain/dataset/model";
import type { DocumentDetails } from "@/domain/document/model";
import { MS_PER_DAY } from "@/lib/calendar-day";
import { placeholderPdf } from "./placeholder-pdf";

type Fields = DatasetApplication["fields"];
// A status and how many days before `now` it was reached, oldest first.
type Step = readonly [ApplicationStatus, number];

type DocumentEntry = {
  key: string;
  details: DocumentDetails;
  fileName: string;
  // Oldest first: days before `now` each version was uploaded, and its label.
  versions: readonly (readonly [number, string | null])[];
};

const documents: readonly DocumentEntry[] = [
  {
    key: "cv-en",
    details: { type: "cv", title: "CV, English", language: "en" },
    fileName: "cv-en.pdf",
    versions: [
      [186, null],
      [118, "backend focus"],
      [44, "autumn update"],
    ],
  },
  {
    key: "cv-de",
    details: { type: "cv", title: "Lebenslauf", language: "de" },
    fileName: "lebenslauf.pdf",
    versions: [
      [183, null],
      [75, "kurz"],
    ],
  },
  {
    key: "letter",
    details: { type: "cover_letter", title: "Cover letter, general", language: "en" },
    fileName: "cover-letter.pdf",
    versions: [[182, null]],
  },
  {
    key: "anlagen",
    details: { type: "attachment_set", title: "Zeugnisse und Zertifikate", language: "de" },
    fileName: "anlagen.pdf",
    versions: [[184, null]],
  },
  {
    key: "certificate",
    details: { type: "certificate", title: "German language certificate, B2", language: "de" },
    fileName: "german-b2.pdf",
    versions: [[187, null]],
  },
];

const english = ["cv-en", "letter"];
const englishCvOnly = ["cv-en"];
const german = ["cv-de", "anlagen"];

// Job descriptions as an applicant pastes them: one long, one short.
const elmvardeDescription = `## About Elmvarde

Elmvarde connects logistics companies across northern Europe: carriers, warehouses and customs brokers exchange shipment data through our platform, about 40 million messages a day.

## The role

You join the Integrations team, six engineers who own every connection between our platform and the systems of our customers. Most of them speak EDI, some speak REST, a few still send files at night.

### What you will do

- Design and build connectors to carrier and warehouse systems
  - EDIFACT and X12 message mapping
  - REST and webhook integrations
- Keep the ingestion pipeline fast and observable
- Take part in the on-call rotation, one week in eight
- Review code and pair with the rest of the team

### What you bring

1. Five or more years of backend development, ideally in **Go** or **Kotlin**
2. Experience with message queues (we run *Kafka*)
3. A habit of writing tests before you are asked to
4. English at a professional level; German is a plus

### Our stack

| Area | Tools |
| --- | --- |
| Languages | Go, Kotlin |
| Data | PostgreSQL, Kafka |
| Infrastructure | Kubernetes, Terraform |
| Observability | OpenTelemetry, Grafana |

> We review every application within two weeks and answer each one.

## The process

1. A call with the recruiter, 30 minutes
2. A technical conversation with two engineers, 60 minutes
3. A system design session with the platform team
4. A final conversation with the head of engineering

---

#### What we offer

- 30 days of holiday
- A training budget of 2,000 EUR a year
- Remote within Germany, with a team week in Hamburg every quarter
- ~~Free fruit~~ A proper coffee machine`;

const lindqvaraDescription = `Backend engineer for the **event ingestion** team.

- Java or Kotlin, Spring Boot
- Kafka and PostgreSQL
- Hybrid, two days a week in the Amsterdam office`;

const de = { country: "Germany" };
const at = { country: "Austria" };
const nl = { country: "Netherlands" };

function buildYearlySalary(min: number | null, max: number | null, asked: number | null = null) {
  return {
    advertised: { min, max },
    asked: { min: asked, max: asked },
    currency: "EUR",
    period: "year" as const,
  };
}

type ApplicationEntry = {
  fields: Fields;
  history: readonly Step[];
  archivedDaysAgo?: number;
  // Document keys; each attaches the version current when it was first sent.
  sent?: readonly string[];
};

const applications: readonly ApplicationEntry[] = [
  {
    fields: {
      companyName: "Zelvar Systems",
      positionTitle: "Senior Backend Engineer",
      seniority: "senior",
      city: "Berlin",
      ...de,
      workMode: "hybrid",
      source: "LinkedIn",
      salary: buildYearlySalary(70000, 85000, 80000),
    },
    history: [
      ["applied", 178],
      ["screening", 171],
      ["rejected", 160],
    ],
    archivedDaysAgo: 150,
    sent: english,
  },
  {
    fields: {
      companyName: "Ombrix",
      positionTitle: "Backend Developer (Kotlin)",
      seniority: "mid",
      city: "Hamburg",
      ...de,
      workMode: "hybrid",
      source: "StepStone",
    },
    history: [
      ["applied", 175],
      ["rejected", 152],
    ],
    archivedDaysAgo: 150,
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Talvenna Health",
      positionTitle: "Software Engineer, Platform",
      seniority: "senior",
      city: "Munich",
      ...de,
      workMode: "hybrid",
      channel: "agency",
      source: "LinkedIn",
      contact: { name: "Mareike Holtz", role: "Recruiter at the agency" },
      notes: "Two interview rounds. Feedback: they wanted more hands-on Kubernetes.",
    },
    history: [
      ["applied", 172],
      ["screening", 168],
      ["interview", 158],
      ["rejected", 149],
    ],
    archivedDaysAgo: 140,
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Brisklane Logistics",
      positionTitle: "Senior Software Engineer",
      seniority: "senior",
      city: "Leipzig",
      ...de,
      workMode: "remote",
      source: "Company careers page",
    },
    history: [
      ["applied", 168],
      ["rejected", 130],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Quintwell Versicherung",
      positionTitle: "Java-Entwickler (m/w/d)",
      seniority: "senior",
      city: "Düsseldorf",
      ...de,
      workMode: "on_site",
      source: "Xing",
    },
    history: [
      ["applied", 165],
      ["rejected", 158],
    ],
    archivedDaysAgo: 150,
    sent: german,
  },
  {
    fields: {
      companyName: "Sablewick Games",
      positionTitle: "Backend Engineer, Live Services",
      seniority: "mid",
      city: "Berlin",
      ...de,
      workMode: "hybrid",
      source: "Welcome to the Jungle",
      notes: "Take-home: a matchmaking service, four hours.",
    },
    history: [
      ["applied", 161],
      ["screening", 155],
      ["assignment", 150],
      ["rejected", 141],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Corventa Energie",
      positionTitle: "Softwareentwickler Backend",
      seniority: "mid",
      city: "Stuttgart",
      ...de,
      workMode: "hybrid",
      channel: "agency",
      source: "Indeed",
    },
    history: [
      ["applied", 158],
      ["rejected", 157],
    ],
    archivedDaysAgo: 150,
    sent: german,
  },
  {
    fields: {
      companyName: "Fennmoor Mobility",
      positionTitle: "Senior Backend Engineer (Go)",
      seniority: "senior",
      city: "Amsterdam",
      ...nl,
      workMode: "hybrid",
      source: "LinkedIn",
      salary: buildYearlySalary(75000, 90000),
      notes: "Relocation package offered.",
    },
    history: [
      ["applied", 154],
      ["screening", 146],
      ["interview", 139],
      ["rejected", 130],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Halvorin Bank",
      positionTitle: "Software Engineer, Payments",
      seniority: "senior",
      city: "Frankfurt am Main",
      ...de,
      workMode: "on_site",
      channel: "referral",
      contact: { name: "Jonas Wendrich", role: "Engineering Manager" },
    },
    history: [
      ["applied", 150],
      ["screening", 147],
      ["interview", 140],
      ["rejected", 126],
    ],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Kestrova",
      positionTitle: "Platform Engineer",
      seniority: "senior",
      ...de,
      workMode: "remote",
      source: "join.com",
    },
    history: [["applied", 147]],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Plumbridge Retail",
      positionTitle: "Senior Developer, E-Commerce",
      seniority: "senior",
      city: "Hamburg",
      ...de,
      workMode: "hybrid",
      source: "StepStone",
    },
    history: [
      ["applied", 143],
      ["rejected", 120],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Varnholt Analytics",
      positionTitle: "Data Engineer",
      seniority: "mid",
      city: "Munich",
      ...de,
      workMode: "hybrid",
      source: "LinkedIn",
      notes: "Withdrew: the role turned out to be mostly reporting.",
    },
    history: [
      ["applied", 139],
      ["screening", 133],
      ["withdrawn", 128],
    ],
    archivedDaysAgo: 125,
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Ostrelle Media",
      positionTitle: "Backend Engineer",
      seniority: "mid",
      city: "Vienna",
      ...at,
      workMode: "hybrid",
      source: "Glassdoor",
    },
    history: [
      ["applied", 135],
      ["rejected", 110],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Tiderock Cloud",
      positionTitle: "Site Reliability Engineer",
      seniority: "senior",
      ...de,
      workMode: "remote",
      channel: "agency",
      source: "LinkedIn",
      contact: { name: "Lena Ostrovic", role: "Talent Partner" },
    },
    history: [
      ["applied", 131],
      ["screening", 127],
      ["interview", 119],
      ["rejected", 104],
    ],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Mirvane",
      positionTitle: "Senior Software Engineer",
      seniority: "senior",
      city: "Berlin",
      ...de,
      workMode: "remote",
      source: "Instaffo",
    },
    history: [
      ["applied", 128],
      ["rejected", 126],
    ],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Glimmerhaus",
      positionTitle: "Fullstack Developer",
      seniority: "mid",
      city: "Leipzig",
      ...de,
      workMode: "on_site",
      source: "Indeed",
    },
    history: [
      ["applied", 124],
      ["rejected", 95],
    ],
    sent: german,
  },
  {
    fields: {
      companyName: "Nettlewood Labs",
      positionTitle: "Backend Engineer, Search",
      seniority: "senior",
      city: "Berlin",
      ...de,
      workMode: "hybrid",
      source: "Company careers page",
      salary: buildYearlySalary(72000, 88000, 84000),
      notes: "Assignment: a small ranking API. Final round with the CTO.",
    },
    history: [
      ["applied", 120],
      ["screening", 114],
      ["assignment", 108],
      ["interview", 99],
      ["rejected", 92],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Arbelon Pharma",
      positionTitle: "Software Engineer, Lab Systems",
      seniority: "mid",
      city: "Frankfurt am Main",
      ...de,
      workMode: "hybrid",
      channel: "agency",
      source: "Xing",
    },
    history: [
      ["applied", 116],
      ["screening", 112],
      ["rejected", 105],
    ],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Cindral",
      positionTitle: "Backend Developer",
      seniority: "mid",
      city: "Düsseldorf",
      ...de,
      workMode: "hybrid",
      source: "StepStone",
    },
    history: [
      ["applied", 112],
      ["rejected", 86],
    ],
    sent: german,
  },
  {
    fields: {
      companyName: "Wexmoor Travel",
      positionTitle: "Senior Kotlin Engineer",
      seniority: "senior",
      city: "Munich",
      ...de,
      workMode: "hybrid",
      source: "LinkedIn",
      notes: "Withdrew: four days a week on site after all.",
    },
    history: [
      ["applied", 106],
      ["screening", 101],
      ["interview", 93],
      ["withdrawn", 85],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Dravenko",
      positionTitle: "Software Engineer",
      seniority: "mid",
      city: "Amsterdam",
      ...nl,
      workMode: "hybrid",
      source: "Jobgether",
    },
    history: [
      ["applied", 101],
      ["rejected", 74],
    ],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Ulmerforst Software",
      positionTitle: "Backend Engineer (Java)",
      seniority: "senior",
      city: "Stuttgart",
      ...de,
      workMode: "hybrid",
      channel: "referral",
      contact: { name: "Katrin Velsberg", role: "Team Lead" },
    },
    history: [
      ["applied", 96],
      ["screening", 92],
      ["interview", 84],
      ["rejected", 77],
    ],
    sent: german,
  },
  {
    fields: {
      companyName: "Brenvik Maritime",
      positionTitle: "Software Developer",
      seniority: "mid",
      city: "Hamburg",
      ...de,
      workMode: "on_site",
      source: "Indeed",
    },
    history: [
      ["applied", 90],
      ["rejected", 88],
    ],
    sent: german,
  },
  {
    fields: {
      companyName: "Solvadra",
      positionTitle: "Senior Backend Engineer",
      seniority: "senior",
      city: "Berlin",
      ...de,
      workMode: "remote",
      source: "LinkedIn",
      salary: buildYearlySalary(80000, 95000, 90000),
      notes: "Rejected after the system design round.",
    },
    history: [
      ["applied", 84],
      ["screening", 79],
      ["interview", 70],
      ["rejected", 64],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Pentaquill",
      positionTitle: "Backend Engineer",
      seniority: "mid",
      city: "Vienna",
      ...at,
      workMode: "hybrid",
      channel: "agency",
      source: "LinkedIn",
    },
    history: [
      ["applied", 78],
      ["rejected", 60],
    ],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Haverlund Versicherung",
      positionTitle: "Softwareentwickler Java (m/w/d)",
      seniority: "senior",
      city: "Düsseldorf",
      ...de,
      workMode: "hybrid",
      source: "Xing",
    },
    history: [
      ["applied", 71],
      ["screening", 66],
      ["rejected", 61],
    ],
    sent: german,
  },
  {
    fields: {
      companyName: "Moskato Foods",
      positionTitle: "Platform Engineer",
      seniority: "senior",
      city: "Leipzig",
      ...de,
      workMode: "hybrid",
      source: "StepStone",
    },
    history: [["applied", 63]],
    sent: english,
  },
  {
    fields: {
      companyName: "Trellisan",
      positionTitle: "Senior Software Engineer, Backend",
      seniority: "senior",
      city: "Berlin",
      ...de,
      workMode: "hybrid",
      source: "Welcome to the Jungle",
      salary: buildYearlySalary(78000, 92000, 88000),
      contact: { name: "Priya Lindholm", role: "Head of Engineering" },
      notes: "Offer: 86k plus a training budget. Decision due at the end of the month.",
    },
    history: [
      ["applied", 55],
      ["screening", 49],
      ["assignment", 44],
      ["interview", 36],
      ["offer", 12],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Grauwerk Automotive",
      positionTitle: "Backend-Entwickler",
      seniority: "mid",
      city: "Munich",
      ...de,
      workMode: "on_site",
      channel: "agency",
      source: "Indeed",
    },
    history: [
      ["applied", 48],
      ["rejected", 30],
    ],
    sent: german,
  },
  {
    fields: {
      companyName: "Elmvarde",
      positionTitle: "Software Engineer, Integrations",
      seniority: "senior",
      city: "Hamburg",
      ...de,
      workMode: "remote",
      source: "LinkedIn",
      notes: "Second round scheduled with the platform team.",
      jobDescription: elmvardeDescription,
    },
    history: [
      ["applied", 41],
      ["screening", 35],
      ["interview", 21],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Lindqvara",
      positionTitle: "Backend Engineer",
      seniority: "senior",
      city: "Amsterdam",
      ...nl,
      workMode: "hybrid",
      source: "Company careers page",
      salary: buildYearlySalary(70000, 82000),
      notes: "Take-home: an event ingestion service, due in a week.",
      jobDescription: lindqvaraDescription,
    },
    history: [
      ["applied", 33],
      ["screening", 27],
      ["assignment", 9],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Querbach Systems",
      positionTitle: "Senior Engineer, Core Services",
      seniority: "senior",
      city: "Frankfurt am Main",
      ...de,
      workMode: "hybrid",
      source: "LinkedIn",
    },
    history: [
      ["applied", 26],
      ["screening", 18],
    ],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Osterlind Analytics",
      positionTitle: "Data Platform Engineer",
      seniority: "senior",
      city: "Berlin",
      ...de,
      workMode: "hybrid",
      source: "StepStone",
    },
    history: [
      ["applied", 19],
      ["rejected", 6],
    ],
    sent: english,
  },
  {
    fields: {
      companyName: "Vantorre",
      positionTitle: "Backend Developer",
      seniority: "mid",
      city: "Stuttgart",
      ...de,
      workMode: "remote",
      source: "join.com",
    },
    history: [["applied", 14]],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Kelmsby",
      positionTitle: "Software Engineer",
      seniority: "senior",
      city: "Vienna",
      ...at,
      workMode: "hybrid",
      channel: "agency",
      source: "LinkedIn",
    },
    history: [["applied", 8]],
    sent: englishCvOnly,
  },
  {
    fields: {
      companyName: "Rastholm",
      positionTitle: "Senior Backend Engineer",
      seniority: "senior",
      city: "Hamburg",
      ...de,
      workMode: "hybrid",
      source: "Xing",
    },
    history: [["applied", 3]],
    sent: english,
  },
  {
    fields: {
      companyName: "Fjellmark",
      positionTitle: "Backend Engineer, Payments",
      seniority: "senior",
      city: "Berlin",
      ...de,
      workMode: "hybrid",
      source: "LinkedIn",
      notes: "Cover letter still to write.",
    },
    history: [["draft", 2]],
  },
  {
    fields: {
      companyName: "Aurisgate",
      positionTitle: "Platform Engineer",
      seniority: "lead",
      city: "Munich",
      ...de,
      workMode: "hybrid",
      source: "Company careers page",
    },
    history: [["draft", 1]],
  },
];

/** The demo account's content, dated back from `now`. */
export function demoDataset(now: Date): Dataset {
  // A working hour on the day `days` before now, varied so that not every event looks alike.
  const getDateDaysAgo = (days: number) => {
    const day = new Date(now.getTime() - days * MS_PER_DAY);
    day.setUTCHours(7 + (days % 9), (days * 17) % 60, 0, 0);
    return day;
  };

  const datasetDocuments: DatasetDocument[] = documents.map((entry) => ({
    key: entry.key,
    details: entry.details,
    versions: entry.versions.map(([days, label], index) => ({
      fileName: entry.fileName,
      format: "pdf",
      label,
      uploadedAt: getDateDaysAgo(days),
      content: placeholderPdf([
        entry.details.title,
        `Version ${index + 1}${label ? `: ${label}` : ""}`,
        "A placeholder file of the Applicator demo account.",
        "Every name and detail in this account is invented.",
      ]),
    })),
  }));

  // The newest version of the document uploaded by `days` before now.
  const versionSentAt = (key: string, days: number): DatasetAttachment => {
    const versions = documents.find((entry) => entry.key === key)?.versions ?? [];
    return { document: key, version: versions.findLastIndex(([uploaded]) => uploaded >= days) };
  };

  return {
    documents: datasetDocuments,
    applications: applications.map((entry) => {
      const firstSent = entry.history[0]?.[1] ?? 0;
      return {
        fields: entry.fields,
        history: entry.history.map(([status, days]) => ({ status, at: getDateDaysAgo(days) })),
        archivedAt:
          entry.archivedDaysAgo === undefined ? null : getDateDaysAgo(entry.archivedDaysAgo),
        attachments: (entry.sent ?? []).map((key) => versionSentAt(key, firstSent)),
      };
    }),
  };
}
