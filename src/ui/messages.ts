import {
  type ApplicationStatus,
  type Channel,
  type ContactPart,
  MAX_JOB_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  type SalaryAmount,
  type SalaryPeriod,
  type SalaryRangeKind,
  type Seniority,
  StatusChangeFailure,
  type WorkMode,
} from "@/domain/application/model";
import { ChartSeries, ChartStep, DashboardRange } from "@/domain/application/dashboard";
import { JsonReadFailure } from "@/domain/application/json";
import { ApplicationSort, SortDirection } from "@/domain/application/list";
import type { DocumentFormat } from "@/domain/document/format";
import { DocumentSort } from "@/domain/document/list";
import {
  type DocumentLanguage,
  type DocumentType,
  DocumentUploadFailure,
  MAX_DOCUMENT_TITLE_LENGTH,
} from "@/domain/document/model";
import { ConsentFailure, DemoEntryFailure, SignInFailureReason } from "@/domain/user/model";
import type { ApplicationFormField } from "./applications/application-form-fields";

/** Every user-facing string, grouped by screen. */
export const messages = {
  app: {
    name: "Applicator",
    description: "Job application tracker",
  },

  home: {
    headline: "Own your job hunt",
    lead: "Applicator keeps an eye on every application: where you applied, what you sent and who went quiet. So you strike with a follow-up instead of wading through a spreadsheet.",
    openDemo: "Open the demo",
    openingDemo: "Opening the demo…",
    viewOnGithub: "View on GitHub",
    note: "Running in demo mode with sample data. Clone the repo to set up your own tracker.",
    // Why "Open the demo" did nothing.
    demoFailed: {
      [DemoEntryFailure.NotConfigured]: "The demo is not available on this server.",
      [DemoEntryFailure.Refused]: "The demo could not be opened. Try again later.",
      [DemoEntryFailure.Unavailable]: "The demo is temporarily unavailable. Try again in a moment.",
    } satisfies Record<DemoEntryFailure, string>,
    whatItDoes: "What it does",
    sections: {
      list: {
        eyebrow: "01 · The list",
        title: "Swamped with applications?",
        text: "Sort and filter them by date, status, company, city and more.",
      },
      application: {
        eyebrow: "02 · Each application",
        title: "Track every lead",
        text: "Follow each application’s status, links, contacts and the exact documents you sent.",
      },
      dashboard: {
        eyebrow: "03 · The dashboard",
        title: "Know your hunting grounds",
        text: "See your response rate, where you send your applications and which of them stall.",
      },
    },
    // Text inside the illustrations, which are pictures: hidden from assistive technology.
    visuals: {
      count: (matching: number, total: number) => `${matching} of ${total}`,
      waiting: (days: number) => `Waiting ${days} d`,
      documentsSent: "Documents sent",
      singleFile: "single file",
      stalled: (days: number) => `stalled ${days}+ days`,
    },
  },

  // The read-only demo: its band in the header, and the popover at every control that would write.
  readOnly: {
    band: {
      mode: "Demo mode",
      summary: "Read-only, with invented data. Nothing you change is saved.",
      leave: "Leave demo",
      // The visible label on narrow; the accessible name stays `leave`.
      leaveShort: "Leave",
    },
    title: "Read-only demo",
    description:
      "Nothing you change here is saved. To run your own tracker, clone the repo on GitHub.",
    viewOnGithub: "View on GitHub",
    gotIt: "Got it",
  },

  nav: {
    label: "Main",
    applications: "Applications",
    documents: "Documents",
    dashboard: "Dashboard",
    signOut: "Sign out",
    // Where the email is not shown beside the button.
    signOutAs: (email: string) => `Sign out (${email})`,
    signedInAs: (email: string) => `Signed in as ${email}`,
    darkTheme: "Dark theme",
    menu: {
      open: "Menu",
      close: "Close menu",
      drawer: "Menu",
    },
  },

  footer: {
    sourceCode: "Source code on GitHub",
    copyright: "© 2026 Ivan Gavrilin",
    // GeoNames requires attribution under CC BY 4.0.
    placeData: "Place names from",
    placeDataSource: "GeoNames",
    placeDataLicence: "CC BY 4.0",
  },

  error: {
    title: "Something went wrong",
    description:
      "The page could not be loaded. Try again, and if it keeps happening, come back later.",
    authUnavailableTitle: "Temporarily unavailable",
    authUnavailableDescription:
      "Your sign-in could not be checked because the service is temporarily unavailable. You are still signed in; try again in a moment.",
    retry: "Try again",
  },

  // Shared by the lists: applications and documents.
  list: {
    sortIndicator: {
      asc: "▲",
      desc: "▼",
    } satisfies Record<SortDirection, string>,
  },

  applications: {
    title: "Applications",
    add: "Add application",
    // The Add button's visible label on narrow; its accessible name stays `add`.
    addShort: "Add",
    back: "Back to applications",
    empty: {
      title: "No applications yet",
      description:
        "Add the first job you have applied for or are preparing to apply for, and it will show up here.",
    },
    // "Engineer at Acme": names one application wherever it must be told apart.
    name: ({ companyName, positionTitle }: { companyName: string; positionTitle: string }) =>
      `${positionTitle} at ${companyName}`,
    columns: {
      appliedAt: "Applied",
      company: "Company and position",
      city: "City",
      status: "Status",
      waiting: "Waiting",
      // In place of "Waiting" on the archived list.
      sinceContact: "Since contact",
      actions: "Actions",
    },
    notApplied: "Not recorded",
    // Days without a response; the short form is shown, the spoken one read out.
    waiting: {
      days: (days: number) => `${days} d`,
      daysSpoken: (days: number) => (days === 1 ? "1 day" : `${days} days`),
      none: "—",
      noneSpoken: "Not waiting",
      noContactSpoken: "No contact yet",
    },
    views: {
      label: "Applications shown",
      active: "Active",
      archived: "Archived",
    },
    nothingMatches: {
      title: "Nothing matches",
      description: "Try another word, or clear the filters.",
    },
    showMore: "Show more",
    // The narrow list's sort select, in place of the column headers.
    sort: {
      label: "Sort",
      option: {
        [ApplicationSort.AppliedAt]: {
          [SortDirection.Descending]: "Applied, newest first",
          [SortDirection.Ascending]: "Applied, oldest first",
        },
        [ApplicationSort.Company]: {
          [SortDirection.Ascending]: "Company, A–Z",
          [SortDirection.Descending]: "Company, Z–A",
        },
        [ApplicationSort.City]: {
          [SortDirection.Ascending]: "City, A–Z",
          [SortDirection.Descending]: "City, Z–A",
        },
        [ApplicationSort.Status]: {
          [SortDirection.Ascending]: "Status",
          [SortDirection.Descending]: "Status, reversed",
        },
        [ApplicationSort.Waiting]: {
          [SortDirection.Descending]: "Waiting, longest first",
          [SortDirection.Ascending]: "Waiting, shortest first",
        },
      } satisfies Record<ApplicationSort, Record<SortDirection, string>>,
      // The order by days on the archived list.
      sinceContact: {
        [SortDirection.Descending]: "Since contact, longest first",
        [SortDirection.Ascending]: "Since contact, shortest first",
      } satisfies Record<SortDirection, string>,
    },
    // A card's second line, and the second line of a row where the City column is not shown.
    positionAndCity: (positionTitle: string, city: string | null) =>
      city === null ? positionTitle : `${positionTitle} · ${city}`,
    search: {
      label: "Search applications",
      placeholder: "Search company, position or city",
    },
    // How many the view holds, and how many the filters let through.
    count: (total: number) => (total === 1 ? "1 application" : `${total} applications`),
    countFiltered: (matching: number, total: number) => `${matching} of ${total} match`,
    filters: {
      label: "Filter",
      waitingLong: (days: number) => `Waiting ${days}+ days`,
      // The city menu's button: "City", "City: Munich", "City: 3".
      cities: (chosen: readonly string[]) =>
        chosen.length === 0 ? "City" : `City: ${chosen.length === 1 ? chosen[0] : chosen.length}`,
      // The country menu's button, as the city menu's.
      countries: (chosen: readonly string[]) =>
        chosen.length === 0
          ? "Country"
          : `Country: ${chosen.length === 1 ? chosen[0] : chosen.length}`,
      // Read as one phrase: "Applied from [day] to [day]".
      appliedDate: {
        label: "Date applied",
        // Pressed while neither end is set; pressing it empties both.
        allTime: "All time",
        from: "Applied from",
        to: "to",
      },
      clear: "Clear filters",
    },
    emptyArchived: {
      title: "No archived applications",
      description:
        "Archive an application to keep it out of the way. It stays here, with its history, until you restore it.",
    },
    actions: {
      // The accessible name of a row action: the visible label, then the application.
      label: (action: string, name: string) => `${action}: ${name}`,
      archive: "Archive",
      unarchive: "Restore",
      delete: "Delete",
      failed: "That did not work. Try again in a moment.",
    },
    statusChange: {
      // The status tag's accessible name: its visible label first.
      trigger: (status: string, name: string) => `${status}. Change status: ${name}`,
      menuTitle: "Move to",
      // A status entered again, such as a further interview round.
      again: (status: string) => `${status} (another round)`,
      failure: {
        [StatusChangeFailure.Invalid]: "The status could not be changed. Choose one from the list.",
        [StatusChangeFailure.Outdated]:
          "This application changed in the meantime. Reload the page and try again.",
      } satisfies Record<StatusChangeFailure, string>,
      failed: "The status could not be changed. Try again in a moment.",
    },
    selection: {
      // A row's or a card's checkbox.
      row: (name: string) => `Select ${name}`,
      // The table header's checkbox, for the rows loaded.
      shown: "Select all shown",
      count: (count: number) => `${count} selected`,
      selectAllMatching: (count: number) => `Select all ${count} matching`,
      clear: "Clear selection",
      changeStatus: "Change status",
      archive: "Archive",
      unarchive: "Restore",
      delete: "Delete",
      partlyFailed: (succeeded: number, failed: number) =>
        `${succeeded} of ${succeeded + failed} done. ${
          failed === 1 ? "The one that failed is" : `The ${failed} that failed are`
        } still selected.`,
      failed: "Nothing was changed. Try again in a moment.",
      // The request broke off: part of the selection may have been changed already.
      unknown: "Something went wrong partway, and some may have changed. Reload the page to see.",
      deleteDialog: {
        title: (count: number) =>
          count === 1 ? "Delete 1 application?" : `Delete ${count} applications?`,
        description: (count: number) =>
          `${count === 1 ? "It" : `All ${count}`} and ${
            count === 1 ? "its" : "their"
          } status history will be deleted permanently. This cannot be undone.`,
        confirm: "Delete permanently",
        deleting: "Deleting…",
        cancel: "Cancel",
      },
    },
    deleteDialog: {
      title: "Delete this application?",
      description: (name: string) =>
        `“${name}” and its status history will be deleted permanently. This cannot be undone. To keep it out of the way instead, archive it.`,
      confirm: "Delete permanently",
      deleting: "Deleting…",
      cancel: "Cancel",
    },
    page: {
      appliedAt: "Applied",
      lastContactAt: "Last contact",
      noContact: "None yet",
      archivedAt: "Archived",
      waiting: "Waiting",
      // In place of "Waiting" on an archived application.
      sinceContact: "Since contact",
      details: "Details",
      history: "Status history",
    },
    salary: {
      range: {
        unknown: () => "Not stated",
        exact: ({ amount }: { amount: string }) => amount,
        between: ({ min, max }: { min: string; max: string }) => `${min}–${max}`,
        from: ({ min }: { min: string }) => `from ${min}`,
        upTo: ({ max }: { max: string }) => `up to ${max}`,
      } satisfies Record<SalaryRangeKind, unknown>,
      period: {
        year: "per year",
        month: "per month",
        day: "per day",
        hour: "per hour",
      } satisfies Record<SalaryPeriod, string>,
      // "60,000–70,000 EUR per year"; the currency may be missing.
      amount: (range: string, currency: string | null, period: string) =>
        [range, currency, period].filter(Boolean).join(" "),
    },
    workMode: {
      on_site: "On site",
      hybrid: "Hybrid",
      remote: "Remote",
    } satisfies Record<WorkMode, string>,
    seniority: {
      junior: "Junior",
      mid: "Mid-level",
      senior: "Senior",
      lead: "Lead",
    } satisfies Record<Seniority, string>,
    channel: {
      direct: "Directly to the employer",
      agency: "Through an agency",
      referral: "By referral",
    } satisfies Record<Channel, string>,
    form: {
      title: "New application",
      paste: {
        title: "Fill in from JSON",
        label: "Application as JSON",
        hint: "Paste one application as a JSON object. It only fills in the form: check the fields, then save as usual.",
        format: "Read about the format",
        apply: "Fill in the form",
        failure: {
          [JsonReadFailure.Malformed]:
            "This is not valid JSON. Check for missing quotes, commas or brackets.",
          [JsonReadFailure.List]: "Paste one application at a time, not a list.",
          [JsonReadFailure.NotAnObject]: 'Paste a JSON object, such as { "companyName": "Acme" }.',
        } satisfies Record<JsonReadFailure, string>,
        filled: "The form is filled in. Check it, then save.",
        rejected: (count: number) =>
          count === 1
            ? "1 value did not fit its field. The field is left empty and marked: change it, or choose “Leave empty”, before saving."
            : `${count} values did not fit their fields. The fields are left empty and marked: change each, or choose “Leave empty”, before saving.`,
        // Saving is refused while a mark stays.
        unresolved:
          "Some pasted values did not fit. Change each marked field, or choose “Leave empty”, before saving.",
        // Accepts a marked field as it is; the visible text first, then the field it concerns.
        leaveEmpty: "Leave empty",
        leaveEmptyLabel: (field: string) => `Leave empty: ${field}`,
        example: {
          label: "Example JSON:",
          copy: "Copy",
          copyLabel: "Copy example JSON",
          download: "Download",
          downloadLabel: "Download example JSON",
          fileName: "application-example.json",
          copied: "Example JSON copied.",
          copyFailed: "The example could not be copied. Download it instead.",
          // Also the first example of docs/application-json.md; a test keeps the two the same.
          value: {
            companyName: "Initech",
            positionTitle: "Senior Platform Engineer",
            seniority: "senior",
            status: "applied",
            appliedAt: "2026-09-01",
            city: "Munich",
            country: "Germany",
            workMode: "hybrid",
            channel: "direct",
            source: "LinkedIn",
            sourceUrl: "https://example.com/jobs/platform-engineer",
            applicationUrl: "https://example.com/jobs/platform-engineer/apply",
            notes: "Kubernetes and Go. Team of six, on call one week in eight.",
            jobDescription:
              "## Senior Platform Engineer\n\nYou run our Kubernetes platform.\n\n- 5+ years with Go\n- Terraform\n",
            salary: {
              advertised: { min: 75000, max: 90000 },
              asked: { min: 85000, max: 85000 },
              currency: "EUR",
              period: "year",
            },
            contact: {
              name: "Jane Doe",
              role: "Technical Recruiter",
              email: "jane.doe@example.com",
            },
          },
        },
        unknownKeys: (keys: readonly string[]) =>
          `Not part of an application, so left out: ${keys.join(", ")}.`,
        // Shown under a field beside its error: what arrived for it.
        rejectedValue: (value: string) => `Pasted: ${value}`,
        // A salary or contact given as something other than an object.
        blockRejected: "Expected an object with the fields the format lists.",
      },
      labels: {
        companyName: "Company",
        positionTitle: "Position",
        seniority: "Seniority",
        status: "Status",
        appliedAt: "Applied on",
        city: "City",
        country: "Country",
        workMode: "Work mode",
        channel: "How you applied",
        source: "Source",
        sourceUrl: "Job posting URL",
        applicationUrl: "Application URL",
        notes: "Notes",
      } satisfies Record<ApplicationFormField, string>,
      workModeUnset: "Not specified",
      seniorityUnset: "Not specified",
      source: {
        hint: "Where you found the job. Pick one from the list or type any name.",
        matches: "Suggested sources",
        // How many sources are suggested, read out as they arrive.
        found: (count: number) => (count === 1 ? "1 source found" : `${count} sources found`),
      },
      city: {
        hint: "Type any place; picking a suggestion also fills in its country.",
        matches: "Suggested cities",
        // How many cities are suggested, read out as they arrive.
        found: (count: number) => (count === 1 ? "1 city found" : `${count} cities found`),
        // A city found by another of its names: "Munich (München)".
        option: (name: string, matchedName: string | null) =>
          matchedName ? `${name} (${matchedName})` : name,
        // What tells same-named cities apart: "Bavaria, Germany".
        place: (parts: readonly string[]) => parts.join(", "),
      },
      errors: {
        companyName: `Enter the company name, up to ${MAX_NAME_LENGTH} characters.`,
        positionTitle: `Enter the position title, up to ${MAX_NAME_LENGTH} characters.`,
        status: "Choose a status from the list.",
        appliedAt:
          "Enter the date you applied. Only a draft or a withdrawn application can go without one.",
        seniority: "Choose a seniority from the list.",
        city: "Enter a city or leave the field empty.",
        country: "Enter a country or leave the field empty.",
        workMode: "Choose a work mode from the list.",
        channel: "Choose how you applied from the list.",
        source: "Enter a source or leave the field empty.",
        sourceUrl: "Enter a full web address starting with http:// or https://.",
        applicationUrl: "Enter a full web address starting with http:// or https://.",
        notes: "Enter notes or leave the field empty.",
      } satisfies Record<ApplicationFormField, string>,
      salary: {
        title: "Salary",
        hint: "Optional. Whole numbers without separators. For a single figure, enter it in both boxes; for “from” or “up to”, fill in one box only.",
        // A row of the salary grid: its label, then the from and to boxes.
        rows: {
          advertised: "Advertised",
          estimated: "Estimated",
          asked: "Asked",
        } satisfies Record<SalaryAmount, string>,
        amounts: {
          advertised: { from: "Advertised: from", to: "Advertised: to" },
          estimated: { from: "Estimated: from", to: "Estimated: to" },
          asked: { from: "Asked: from", to: "Asked: to" },
        } satisfies Record<SalaryAmount, { from: string; to: string }>,
        currency: "Currency",
        period: "Period",
        errors: {
          amount: "Enter whole numbers without separators, the first no higher than the second.",
          currency: "Enter a three-letter currency code, such as EUR.",
          period: "Choose a period from the list.",
        },
      },
      contact: {
        title: "Contact",
        // "Jane Doe · Recruiter", from whichever of the two is known.
        summary: (parts: readonly string[]) => parts.join(" · "),
        labels: {
          name: "Contact name",
          role: "Contact role",
          email: "Contact email",
          phone: "Contact phone",
          url: "Contact profile URL",
        } satisfies Record<ContactPart, string>,
        errors: {
          name: "Enter a name or leave the field empty.",
          role: "Enter a role or leave the field empty.",
          email: "Enter a valid email address or leave the field empty.",
          phone: "Enter a phone number or leave the field empty.",
          url: "Enter a full web address starting with http:// or https://.",
        } satisfies Record<ContactPart, string>,
      },
      panel: {
        // Read after the title of a closed panel that holds nothing yet.
        add: "Add",
      },
      jobDescription: {
        title: "Job description",
        label: "Job description",
        viewLabel: "Job description view",
        read: "Read",
        edit: "Edit",
        placeholder: "Paste the job description",
        error: `Shorten the job description to ${MAX_JOB_DESCRIPTION_LENGTH.toLocaleString("en-US")} characters or fewer.`,
        showAll: "Show all",
        showLess: "Show less",
        // The accessible name of a task list checkbox, by its state.
        task: (isDone: boolean) => (isDone ? "Done" : "Not done"),
      },
      documents: {
        title: "Documents",
        count: (count: number) => `${count} attached`,
        listLabel: "Attached documents",
        empty: "Nothing attached yet. Add the CV and the cover letter you are sending.",
        // The version button's accessible name, and the title of its menu.
        version: (title: string) => `Version of ${title} sent`,
        versionMenuTitle: "Version sent",
        remove: (title: string) => `Remove ${title}`,
        addGroup: "Add a document",
        type: "Type",
        // The type select's first option, which narrows nothing.
        anyType: "Type",
        document: "Document",
        placeholder: {
          any: "Find a document to attach",
          cv: "Find a CV to attach",
          attachment_set: "Find an attachment set to attach",
          certificate: "Find a certificate to attach",
          diploma: "Find a diploma to attach",
          reference: "Find a reference to attach",
          portfolio: "Find a portfolio to attach",
          cover_letter: "Find a cover letter to attach",
          application_pack: "Find an application pack to attach",
          other: "Find a document to attach",
        } satisfies Record<DocumentType | "any", string>,
        add: "Add",
        options: "Documents",
        // Shown instead of the date of a document already attached.
        attached: "attached",
        nothingMatches: (text: string) => `Nothing matches “${text}”.`,
        noDocuments: "No documents yet.",
        uploadAndAttach: "Upload and attach…",
        refused:
          "The documents could not be attached: one of them may have been deleted meanwhile. Reload the page and try again.",
      },
      rejected: "The application could not be saved. Check the details and try again.",
      saveFailed: "The application could not be saved. Try again in a moment.",
      submit: "Save application",
      saveChanges: "Save changes",
      saving: "Saving…",
      saved: "Changes saved.",
    },
    status: {
      draft: "Draft",
      applied: "Applied",
      screening: "Screening",
      assignment: "Assignment",
      interview: "Interview",
      offer: "Offer",
      rejected: "Rejected",
      withdrawn: "Withdrawn",
    } satisfies Record<ApplicationStatus, string>,
  },

  documents: {
    title: "Documents",
    upload: "Upload document",
    empty: {
      title: "No documents yet",
      description: "Upload a CV, cover letter or certificate and it will show up here.",
    },
    type: {
      cv: "CV",
      attachment_set: "Attachment set",
      certificate: "Certificate",
      diploma: "Diploma",
      reference: "Reference",
      portfolio: "Portfolio",
      cover_letter: "Cover letter",
      application_pack: "Application pack",
      other: "Other",
    } satisfies Record<DocumentType, string>,
    language: {
      en: "English",
      de: "German",
      ru: "Russian",
    } satisfies Record<DocumentLanguage, string>,
    languageUnset: "Not specified",
    format: {
      pdf: "PDF",
      doc: "DOC",
      docx: "DOCX",
      odt: "ODT",
      rtf: "RTF",
      txt: "TXT",
      png: "PNG",
      jpeg: "JPEG",
      webp: "WebP",
    } satisfies Record<DocumentFormat, string>,
    // "PDF, 240.5 kB"
    fileSummary: (format: string, size: string) => `${format}, ${size}`,
    columns: {
      document: "Document",
      type: "Type",
      language: "Language",
      version: "Version",
      uploaded: "Uploaded",
      actions: "Actions",
    },
    // Between the file summary and the day uploaded on a card: "PDF, 240.5 kB · 2 Oct".
    summarySeparator: " · ",
    // The sort select below wide, in place of the column headers.
    sort: {
      label: "Sort",
      option: {
        [DocumentSort.Uploaded]: {
          [SortDirection.Descending]: "Uploaded, newest first",
          [SortDirection.Ascending]: "Uploaded, oldest first",
        },
        [DocumentSort.Title]: {
          [SortDirection.Ascending]: "Title, A–Z",
          [SortDirection.Descending]: "Title, Z–A",
        },
        [DocumentSort.Type]: {
          [SortDirection.Ascending]: "Type",
          [SortDirection.Descending]: "Type, reversed",
        },
        [DocumentSort.Language]: {
          [SortDirection.Ascending]: "Language",
          [SortDirection.Descending]: "Language, reversed",
        },
      } satisfies Record<DocumentSort, Record<SortDirection, string>>,
    },
    // How many the list holds, and how many the search and filters let through.
    count: (total: number) => (total === 1 ? "1 document" : `${total} documents`),
    countFiltered: (matching: number, total: number) => `${matching} of ${total} shown`,
    search: {
      label: "Search documents",
      placeholder: "Search titles, file names and versions",
    },
    // The row's link, which opens the chosen version's file; the version only when there are versions.
    open: (title: string, version: string | null) =>
      version === null
        ? `Open ${title} (opens in a new tab)`
        : `Open ${title}, version ${version} (opens in a new tab)`,
    filters: {
      label: "Filter",
      types: "Type",
      languages: "Language",
      clear: "Clear filters",
    },
    nothingMatches: {
      title: "Nothing matches",
      description: "Try another word, or clear the filters.",
    },
    showMore: "Show more",
    versions: {
      // The version select's accessible name.
      select: (title: string) => `Version of ${title}`,
      // A version without a label: the first upload, then by its place counting from it.
      original: "Original",
      numbered: (number: number) => `Version ${number}`,
    },
    actions: {
      // The accessible name of an action: the visible label, then what it acts on.
      label: (action: string, name: string) => `${action}: ${name}`,
      download: "Download",
      addVersion: "Add version",
      rename: "Rename",
      delete: "Delete",
      failed: "That did not work. Try again in a moment.",
      inUse: "This document was attached to an application meanwhile, so it was not deleted.",
    },
    form: {
      file: "File",
      chooseFile: "Choose file",
      fileHint: (maxSize: string) =>
        `PDF, Word (DOC, DOCX), OpenDocument text, RTF, plain text, or an image (PNG, JPEG, WebP), up to ${maxSize}.`,
      type: "Type",
      title: "Title",
      language: "Language",
      label: "Version label",
      labelHint: "Optional. What sets this file apart, such as “backend-heavy” or “short”.",
      errors: {
        fileMissing: "Choose a file.",
        title: `Enter a title, up to ${MAX_DOCUMENT_TITLE_LENGTH} characters.`,
      },
      cancel: "Cancel",
      submit: "Upload",
      submitting: "Uploading…",
      failure: {
        [DocumentUploadFailure.Invalid]:
          "The upload could not be read. Check the fields and try again.",
        [DocumentUploadFailure.Empty]: "This file is empty. Choose another one.",
        [DocumentUploadFailure.TooLarge]:
          "This file is larger than the limit given above. Choose a smaller one.",
        [DocumentUploadFailure.UnsupportedType]:
          "Files of this type are not accepted. Choose a PDF, a Word, OpenDocument, RTF or text file, or an image.",
        [DocumentUploadFailure.ContentMismatch]:
          "This file’s content does not match its extension. Save it again in its own format, then upload it.",
        [DocumentUploadFailure.Missing]: "This document no longer exists. Reload the page.",
      } satisfies Record<DocumentUploadFailure, string>,
      failed: "The file could not be uploaded. Try again in a moment.",
    },
    uploadDialog: {
      title: "Upload document",
      description: "A document is one CV, letter or certificate. Its first version is this file.",
    },
    versionDialog: {
      title: (name: string) => `New version of “${name}”`,
      description:
        "The new file becomes the current version. The earlier ones stay as they are and can still be downloaded.",
    },
    renameDialog: {
      title: "Rename document",
      submit: "Save",
      saving: "Saving…",
      cancel: "Cancel",
      rejected: `Enter a title, up to ${MAX_DOCUMENT_TITLE_LENGTH} characters.`,
    },
    // Shown instead of the delete confirmation while applications hold the document.
    inUseDialog: {
      title: "This document is still in use",
      // Follows the document's title, which is shown in bold.
      description: (count: number) =>
        ` is attached to ${count === 1 ? "1 application" : `${count} applications`}, so it can’t be deleted. Detach it from each of them first.`,
      filter: "Filter applications",
      filterPlaceholder: "Filter by company or position",
      count: (total: number) =>
        `${total === 1 ? "1 application" : `${total} applications`}, newest first`,
      countFiltered: (matching: number, total: number) =>
        `${matching} of ${total} ${total === 1 ? "application" : "applications"}`,
      versionColumn: "Version sent",
      // "Interview · Frontend Engineer", then " · Archived" for an archived one.
      summary: (status: string, position: string, isArchived: boolean) =>
        [status, position, ...(isArchived ? ["Archived"] : [])].join(" · "),
      nothingMatches: "No application matches.",
      note: "Archived and closed applications count too: they record what you sent.",
      close: "Close",
    },
    deleteDialog: {
      title: "Delete this document?",
      // `versions` is null for a document without versions to tell apart.
      description: (name: string, versions: number | null) =>
        versions === null
          ? `“${name}” will be deleted permanently. This cannot be undone.`
          : `“${name}” and its ${versions === 1 ? "version" : `${versions} versions`} will be deleted permanently. This cannot be undone.`,
      confirm: "Delete permanently",
      deleting: "Deleting…",
      cancel: "Cancel",
    },
  },

  dashboard: {
    title: "Dashboard",
    period: {
      label: "Period",
      ranges: {
        [DashboardRange.All]: "All time",
        [DashboardRange.Today]: "Today",
        [DashboardRange.ThisWeek]: "This week",
        [DashboardRange.ThisMonth]: "This month",
      },
      from: "From",
      to: "to",
      includeArchived: "Include archived",
      // "10 Aug 2026 – 10 Nov 2026"
      span: (from: string, to: string) => `${from} – ${to}`,
    },
    summary: {
      title: "Summary",
      applications: (count: number) => (count === 1 ? "application" : "applications"),
      sentAndDrafts: (sent: number, drafts: number) =>
        `${sent} sent, ${drafts} ${drafts === 1 ? "draft" : "drafts"}`,
      statuses: "Statuses in the period",
      share: (percent: number) => `${percent}%`,
    },
    firstResponse: {
      title: "First response",
      median: "Median",
      days: (count: number) => (count === 1 ? "day" : "days"),
      answers: (count: number) => (count === 1 ? "from 1 answer" : `from ${count} answers`),
      none: "No answers yet",
    },
    responseRate: {
      title: "Response rate",
      answered: (answered: number, sent: number) => `${answered} of ${sent} got an answer`,
    },
    overTime: {
      title: "Over time",
      steps: {
        label: "Step",
        [ChartStep.Day]: "Day",
        [ChartStep.Week]: "Week",
        [ChartStep.Month]: "Month",
      },
      tooManyPoints: "Too many points for a narrow screen",
      // Why a step is not offered: the whole period is one of its buckets.
      stepTooLong: {
        [ChartStep.Day]: "The period fits in one day: pick a shorter step",
        [ChartStep.Week]: "The period fits in one week: pick a shorter step",
        [ChartStep.Month]: "The period fits in one month: pick a shorter step",
      } satisfies Record<ChartStep, string>,
      lines: "Lines shown",
      series: {
        [ChartSeries.Sent]: "Sent",
        [ChartSeries.Screening]: "Screening",
        [ChartSeries.Assignments]: "Assignments",
        [ChartSeries.Interviews]: "Interviews",
        [ChartSeries.Offers]: "Offers",
        [ChartSeries.Rejections]: "Rejections",
        [ChartSeries.Withdrawn]: "Withdrawn",
      } satisfies Record<ChartSeries, string>,
      yAxis: "Applications",
      xAxis: {
        [ChartStep.Day]: "Day",
        [ChartStep.Week]: "Week starting",
        [ChartStep.Month]: "Month",
      } satisfies Record<ChartStep, string>,
      // The chart's accessible name: "Events per week: Sent 98, Interviews 12".
      description: (step: ChartStep, totals: readonly { label: string; total: number }[]) =>
        `Events per ${step}: ${totals.map(({ label, total }) => `${label} ${total}`).join(", ")}`,
      tableCaption: "Events per period",
      noLines: "Choose at least one line above.",
    },
    waiting: {
      title: "Waiting now",
      sortButton: "Applied",
      sortLabel: {
        asc: "Sorted by date applied, oldest first. Reverse",
        desc: "Sorted by date applied, newest first. Reverse",
      } satisfies Record<SortDirection, string>,
      open: "open",
      long: (days: number) => `${days}+ days`,
      rowLabel: ({ companyName, positionTitle }: { companyName: string; positionTitle: string }) =>
        `Open ${positionTitle} at ${companyName}`,
      all: (count: number) => `All ${count} on the applications list`,
      none: "Nothing is waiting for an answer.",
    },
    breakdown: {
      bySource: "By source",
      byCountry: "By country",
      byCity: "By city",
      sources: (count: number) => (count === 1 ? "source" : "sources"),
      countries: (count: number) => (count === 1 ? "country" : "countries"),
      cities: (count: number) => (count === 1 ? "city" : "cities"),
      notSpecified: "Not specified",
      otherCities: (count: number) => `Other: ${count} cities`,
      showAll: (count: number) => `Show all ${count}`,
      showFewer: "Show fewer",
      // A row's tooltip: "LinkedIn: 34".
      rowTitle: (label: string, count: number) => `${label}: ${count}`,
    },
  },

  signIn: {
    title: "Sign in",
    description:
      "Enter the email address of your account and we will send you a one-time sign-in link. No password needed. There is no public registration.",
    emailLabel: "Email address",
    submit: "Send sign-in link",
    sending: "Sending…",
    invalidEmail: "Enter a valid email address.",
    // Supabase counts requests per network, not per email address.
    rateLimited:
      "Too many sign-in requests came from your network. Wait a few minutes, then try again.",

    failureTitle: "Sign-in did not complete",
    failure: {
      [SignInFailureReason.LinkExpired]:
        "This sign-in link has expired or was already used. Links work once and expire after an hour, and some mail systems open them on delivery. Request a new one below.",
      [SignInFailureReason.LinkInvalid]: "This sign-in link is not valid. Request a new one below.",
      [SignInFailureReason.VerifierMissing]:
        "Open the link in the same browser where you requested it. A sign-in link only works in the browser that asked for it, so another device or a private window will not do. Request a new link from this browser below.",
      [SignInFailureReason.SessionExpired]: "Your session has ended. Sign in again to continue.",
      [SignInFailureReason.Unavailable]:
        "Sign-in is temporarily unavailable. Please try again in a moment.",
    } satisfies Record<SignInFailureReason, string>,

    inbox: {
      title: "Check your inbox",
      // True whether or not the address has an account, and says neither.
      // Split around the address, which is rendered in bold between the two.
      sentToBefore: "If an account exists for",
      sentToAfter: ", a sign-in link is on its way.",
      hint: "Open it in this browser to finish signing in. The link works once and expires after an hour.",
      noAccounts:
        "This application does not create accounts. To run your own tracker, set it up from the repository.",
      viewOnGithub: "View on GitHub",
      // A repeat within a minute sends nothing; the link already sent still works.
      resent: "Requested again. If an account exists, a sign-in link is on its way.",
      sendAgain: "Send again",
      useDifferentAddress: "Use a different address",
    },
  },

  oauthConsent: {
    title: "Connect an assistant",
    heading: (clientName: string) => `Allow ${clientName} to use Applicator as you?`,
    access:
      "It will read your applications, their status history and your documents' names and versions, and it can record new applications. It cannot change or delete anything, and it never sees the files themselves.",
    returnsTo: "After you decide, your browser returns to",
    allow: "Allow",
    deny: "Deny",
    deciding: "Saving your decision…",
    unknown: {
      title: "This request is no longer open",
      description:
        "It has expired or was already decided. Start connecting again from the assistant.",
    },
    readOnly: {
      title: "The demo account cannot be connected",
      description: "Sign in with your own account to connect an assistant to it.",
    },
    failure: {
      [ConsentFailure.Unknown]:
        "This request has expired or was already decided. Start connecting again from the assistant.",
      [ConsentFailure.Unavailable]:
        "Your decision could not be saved just now. Please try again in a moment.",
    } satisfies Record<ConsentFailure, string>,
  },
} as const;
