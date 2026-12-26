import { render, screen, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  type Application,
  contactParts,
  MAX_JOB_DESCRIPTION_LENGTH,
  type SalaryPeriod,
  salaryAmounts,
} from "@/domain/application/model";
import type { ApplicationRejection } from "@/domain/application/schema";
import type { CityMatch } from "@/domain/city/model";
import { buildApplication } from "@/test/application.fixture";
import { Toaster } from "@/ui/kit/sonner";
import { messages } from "@/ui/messages";
import {
  ApplicationForm,
  type CreateApplicationAction,
  type UpdateApplicationAction,
} from "./ApplicationForm";
import { applicationFormFields } from "./application-form-fields";

const t = messages.applications.form;
const citySearch = { action: "/api/cities", name: "q" };
const sourceSearch = { action: "/api/sources", name: "q" };
const JSON_FORMAT_HREF = "https://example.com/application-json";
const hamburg: CityMatch = {
  id: 2911298,
  name: "Hamburg",
  country: "Germany",
  region: "Hamburg",
  district: null,
  matchedName: null,
};

const server = setupServer(
  http.get(`*${citySearch.action}`, () => HttpResponse.json([hamburg])),
  http.get(`*${sourceSearch.action}`, () => HttpResponse.json(["LinkedIn"])),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

// Sonner keeps its toasts in module state, which outlives each test's render.
afterEach(() => {
  toast.dismiss();
  server.resetHandlers();
});

afterAll(() => server.close());

function renderForm(
  outcome: () => Promise<ApplicationRejection> = () => Promise.resolve({ invalidFields: [] }),
  application?: Application,
) {
  const mockCreate = vi.fn<CreateApplicationAction>(outcome);
  const mockUpdate = vi.fn<UpdateApplicationAction>(outcome);
  const target =
    application === undefined ? { create: mockCreate } : { application, update: mockUpdate };
  render(
    <>
      <ApplicationForm
        {...target}
        backHref="/list"
        citySearch={citySearch}
        sourceSearch={sourceSearch}
        jsonFormatHref={JSON_FORMAT_HREF}
        documents={[]}
        uploadDocument={vi.fn()}
      />
      <Toaster />
    </>,
  );
  return { mockCreate, mockUpdate, user: userEvent.setup() };
}

function getTextbox(name: string) {
  return screen.getByRole("textbox", { name });
}

function getSubmitButton() {
  return screen.getByRole("button", { name: t.submit });
}

function getSaveChangesButton() {
  return screen.getByRole("button", { name: t.saveChanges });
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(getTextbox(t.labels.companyName), "Acme");
  await user.type(getTextbox(t.labels.positionTitle), "Engineer");
}

describe("ApplicationForm", () => {
  it("labels every field", () => {
    renderForm();

    for (const field of applicationFormFields) {
      expect(screen.getByLabelText(t.labels[field])).toBeVisible();
    }
    expect(screen.getByRole("combobox", { name: t.labels.status })).toHaveValue("draft");
    expect(screen.getByRole("link", { name: messages.applications.back })).toHaveAttribute(
      "href",
      "/list",
    );
  });

  it("refuses a missing company name without calling the server", async () => {
    const { mockCreate, user } = renderForm();

    await user.type(getTextbox(t.labels.positionTitle), "Engineer");
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.companyName);
    expect(getTextbox(t.labels.companyName)).toHaveAccessibleDescription(t.errors.companyName);
    expect(getTextbox(t.labels.companyName)).toBeInvalid();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("shows no error before the first submit", async () => {
    const { user } = renderForm();

    await user.type(getTextbox(t.labels.sourceUrl), "not a url");
    await user.tab();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(getTextbox(t.labels.sourceUrl)).not.toHaveAttribute("aria-invalid");
  });

  it("revalidates every change once a submit has failed", async () => {
    const { user } = renderForm();

    await user.click(getSubmitButton());
    expect(await screen.findByText(t.errors.companyName)).toBeVisible();

    await user.type(getTextbox(t.labels.companyName), "A");
    expect(screen.queryByText(t.errors.companyName)).not.toBeInTheDocument();
    expect(getTextbox(t.labels.companyName)).toBeValid();

    await user.clear(getTextbox(t.labels.companyName));
    expect(screen.getByText(t.errors.companyName)).toBeVisible();

    await user.type(getTextbox(t.labels.sourceUrl), "not a url");
    expect(screen.getByText(t.errors.sourceUrl)).toBeVisible();
  });

  it("sends the parsed values: blanks as null, the day as its local midnight", async () => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await user.selectOptions(
      screen.getByRole("combobox", { name: t.labels.status }),
      messages.applications.status.applied,
    );
    await user.type(screen.getByLabelText(t.labels.appliedAt), "2026-09-01");
    await user.selectOptions(
      screen.getByRole("combobox", { name: t.labels.workMode }),
      messages.applications.workMode.remote,
    );
    await user.type(getTextbox(t.labels.applicationUrl), "https://example.com/apply");
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({
      companyName: "Acme",
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: new Date(2026, 8, 1),
      workMode: "remote",
      applicationUrl: "https://example.com/apply",
      city: null,
      source: null,
      notes: null,
    });
  });

  it("asks for the applied date of a sent application, until it is a draft again", async () => {
    const { mockCreate, user } = renderForm();
    const status = screen.getByRole("combobox", { name: t.labels.status });

    await fillRequired(user);
    await user.selectOptions(status, messages.applications.status.applied);
    await user.click(getSubmitButton());

    expect(await screen.findByText(t.errors.appliedAt)).toBeVisible();
    expect(mockCreate).not.toHaveBeenCalled();

    await user.selectOptions(status, messages.applications.status.draft);
    await vi.waitFor(() => expect(screen.queryByText(t.errors.appliedAt)).not.toBeInTheDocument());
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
  });

  it("sends a source outside the suggestions as typed, its spaces cleaned", async () => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await user.type(
      screen.getByRole("combobox", { name: t.labels.source }),
      " Berlin  Tech Meetup ",
    );
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({ source: "Berlin Tech Meetup" });
  });

  it("sends the source picked from the suggestions", async () => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByRole("combobox", { name: t.labels.source }), "linked in");
    await user.click(await screen.findByRole("option", { name: "LinkedIn" }));
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({ source: "LinkedIn" });
  });

  it("sends no work mode when none is chosen", async () => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({ workMode: null, appliedAt: null });
  });

  it("shows the fields the server rejected", async () => {
    const { user } = renderForm(() => Promise.resolve({ invalidFields: ["applicationUrl"] }));

    await fillRequired(user);
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.applicationUrl);
    expect(getTextbox(t.labels.applicationUrl)).toHaveAccessibleDescription(
      t.errors.applicationUrl,
    );
    // The error shows before the pending save settles; wait for the button.
    expect(await screen.findByRole("button", { name: t.submit })).toBeEnabled();
  });

  it("says so when the server rejects a field the form does not show", async () => {
    const { user } = renderForm(() => Promise.resolve({ invalidFields: ["salary"] }));

    await fillRequired(user);
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(t.rejected);
  });

  it("keeps the input and reports a failed save", async () => {
    const { user } = renderForm(() => Promise.reject(new Error("network down")));

    await fillRequired(user);
    await user.click(getSubmitButton());

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(t.saveFailed)).toBeVisible();
    expect(getTextbox(t.labels.companyName)).toHaveValue("Acme");
    // The error shows before the pending save settles; wait for the button.
    expect(await screen.findByRole("button", { name: t.submit })).toBeEnabled();
  });

  it("disables submitting while the save is pending", async () => {
    const { promise, resolve } = Promise.withResolvers<ApplicationRejection>();
    const { mockCreate, user } = renderForm(() => promise);

    await fillRequired(user);
    await user.click(getSubmitButton());

    const pending = await screen.findByRole("button", { name: t.saving });
    expect(pending).toBeDisabled();
    await user.click(pending);
    expect(mockCreate).toHaveBeenCalledOnce();

    // React entangles async transitions: one left pending would hold every later test's.
    resolve({ invalidFields: [] });
    expect(await screen.findByRole("button", { name: t.submit })).toBeEnabled();
  });
});

describe("ApplicationForm before hydration", () => {
  it("renders saving disabled, as a submit then would reach the browser's default", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <ApplicationForm
        create={vi.fn()}
        backHref="/list"
        citySearch={citySearch}
        sourceSearch={sourceSearch}
        documents={[]}
        uploadDocument={vi.fn()}
      />,
    );

    expect(within(container).getByRole("button", { name: t.submit })).toBeDisabled();
  });
});

describe("ApplicationForm salary", () => {
  const salaryText = t.salary;

  async function openSalary(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByText(salaryText.title));
  }

  it("keeps the salary section closed until asked for", async () => {
    const { user } = renderForm();

    expect(getTextbox(salaryText.amounts.advertised.from)).not.toBeVisible();

    await openSalary(user);

    expect(getTextbox(salaryText.amounts.advertised.from)).toBeVisible();
  });

  it("gives every input of the form a distinct accessible name", () => {
    renderForm();
    const names = [
      ...applicationFormFields.map((field) => t.labels[field]),
      ...salaryAmounts.flatMap((amount) => [
        salaryText.amounts[amount].from,
        salaryText.amounts[amount].to,
      ]),
      salaryText.currency,
      salaryText.period,
      ...contactParts.map((part) => t.contact.labels[part]),
    ];

    // getByLabelText throws when a name matches more than one control.
    for (const name of names) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
    expect(new Set(names).size).toBe(names.length);
  });

  it("sends a single figure, a range and an open end in the encoding the schema defines", async () => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await openSalary(user);
    await user.type(getTextbox(salaryText.amounts.advertised.from), "60000");
    await user.type(getTextbox(salaryText.amounts.advertised.to), "70000");
    await user.type(getTextbox(salaryText.amounts.asked.from), "72000");
    await user.type(getTextbox(salaryText.amounts.asked.to), "72000");
    await user.type(getTextbox(salaryText.amounts.estimated.from), "75000");
    await user.clear(getTextbox(salaryText.currency));
    await user.type(getTextbox(salaryText.currency), "chf");
    await user.selectOptions(
      screen.getByRole("combobox", { name: salaryText.period }),
      messages.applications.salary.period.month,
    );
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0].salary).toEqual({
      advertised: { min: 60_000, max: 70_000 },
      estimated: { min: 75_000, max: null },
      asked: { min: 72_000, max: 72_000 },
      currency: "CHF",
      period: "month",
    });
  });

  it("sends every amount as unknown and the period as per year when the section is left alone", async () => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0].salary).toEqual({
      advertised: { min: null, max: null },
      estimated: { min: null, max: null },
      asked: { min: null, max: null },
      currency: "EUR",
      period: "year",
    });
  });

  it.each([
    ["a minimum above the maximum", "80000", "70000"],
    ["a figure with separators", "60,000", ""],
    ["a fractional figure", "60000.5", ""],
  ])("pins %s to that amount alone", async (_, from, to) => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await openSalary(user);
    await user.type(getTextbox(salaryText.amounts.asked.from), from);
    if (to) {
      await user.type(getTextbox(salaryText.amounts.asked.to), to);
    }
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(salaryText.errors.amount);
    expect(getTextbox(salaryText.amounts.asked.from)).toBeInvalid();
    expect(getTextbox(salaryText.amounts.asked.from)).toHaveAccessibleDescription(
      expect.stringContaining(salaryText.errors.amount),
    );
    expect(getTextbox(salaryText.amounts.advertised.from)).toBeValid();
    expect(getTextbox(salaryText.amounts.estimated.from)).toBeValid();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("clears a range error once either end puts the range right", async () => {
    const { user } = renderForm();

    await fillRequired(user);
    await openSalary(user);
    await user.type(getTextbox(salaryText.amounts.asked.from), "80000");
    await user.type(getTextbox(salaryText.amounts.asked.to), "70000");
    await user.click(getSubmitButton());
    expect(await screen.findByText(salaryText.errors.amount)).toBeVisible();

    await user.type(getTextbox(salaryText.amounts.asked.to), "0");

    expect(screen.queryByText(salaryText.errors.amount)).not.toBeInTheDocument();
    expect(getTextbox(salaryText.amounts.asked.from)).toBeValid();
  });

  it("refuses a currency that is not three letters", async () => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await openSalary(user);
    await user.clear(getTextbox(salaryText.currency));
    await user.type(getTextbox(salaryText.currency), "E1");
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(salaryText.errors.currency);
    expect(getTextbox(salaryText.currency)).toBeInvalid();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("opens the closed section to show an amount the server rejected", async () => {
    const { user } = renderForm(() => Promise.resolve({ invalidFields: ["salary.estimated"] }));

    await fillRequired(user);
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(salaryText.errors.amount);
    expect(getTextbox(salaryText.amounts.estimated.from)).toBeVisible();
    expect(getTextbox(salaryText.amounts.estimated.from)).toBeInvalid();
    expect(getTextbox(salaryText.amounts.advertised.from)).toBeValid();
  });
});

describe("ApplicationForm contact", () => {
  const contactText = t.contact;

  it("keeps the contact section closed until asked for, and sends blanks as unknown", async () => {
    const { mockCreate, user } = renderForm();

    expect(getTextbox(contactText.labels.name)).not.toBeVisible();
    await fillRequired(user);
    await user.click(screen.getByText(contactText.title));
    await user.type(getTextbox(contactText.labels.name), "Jane Doe");
    await user.type(getTextbox(contactText.labels.email), "jane@example.com");
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0].contact).toEqual({
      name: "Jane Doe",
      role: null,
      email: "jane@example.com",
      phone: null,
      url: null,
    });
  });

  it("opens the closed section to show a malformed email", async () => {
    const { mockCreate, user } = renderForm();

    await fillRequired(user);
    await user.click(screen.getByText(contactText.title));
    await user.type(getTextbox(contactText.labels.email), "jane at example");
    await user.click(screen.getByText(contactText.title));
    await user.click(getSubmitButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(contactText.errors.email);
    expect(getTextbox(contactText.labels.email)).toBeVisible();
    expect(getTextbox(contactText.labels.email)).toBeInvalid();
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

describe("ApplicationForm editing an application", () => {
  const stored = buildApplication({
    companyName: "Globex",
    positionTitle: "Platform Engineer",
    seniority: "senior",
    status: "interview",
    city: "Berlin",
    channel: "agency",
    source: "LinkedIn",
    notes: "Second round booked",
    salary: {
      advertised: { min: 60_000, max: 70_000 },
      estimated: { min: null, max: null },
      asked: { min: null, max: null },
      currency: "EUR",
      period: "year",
    },
    contact: { name: "Jane Doe", role: null, email: null, phone: null, url: null },
  });

  function renderEdit(outcome?: () => Promise<ApplicationRejection>) {
    return renderForm(outcome, stored);
  }

  it("shows every stored value, with the sections that hold some open", () => {
    renderEdit();

    expect(getTextbox(t.labels.companyName)).toHaveValue("Globex");
    expect(getTextbox(t.labels.positionTitle)).toHaveValue("Platform Engineer");
    expect(screen.getByRole("combobox", { name: t.labels.seniority })).toHaveValue("senior");
    expect(screen.getByRole("combobox", { name: t.labels.city })).toHaveValue("Berlin");
    expect(screen.getByRole("combobox", { name: t.labels.channel })).toHaveValue("agency");
    expect(screen.getByRole("combobox", { name: t.labels.source })).toHaveValue("LinkedIn");
    expect(getTextbox(t.labels.notes)).toHaveValue("Second round booked");
    expect(getTextbox(t.salary.amounts.advertised.from)).toBeVisible();
    expect(getTextbox(t.salary.amounts.advertised.from)).toHaveValue("60000");
    expect(getTextbox(t.contact.labels.name)).toBeVisible();
    expect(getTextbox(t.contact.labels.name)).toHaveValue("Jane Doe");
  });

  it("sums up the contact by name and role, as they are typed", async () => {
    const { user } = renderEdit();

    expect(screen.getByText(t.contact.summary(["Jane Doe"]))).toBeVisible();

    await user.type(getTextbox(t.contact.labels.role), "Recruiter");

    expect(screen.getByText(t.contact.summary(["Jane Doe", "Recruiter"]))).toBeVisible();
  });

  it("sums up the advertised salary, as it is typed", async () => {
    const { user } = renderEdit();

    expect(screen.getByText("60,000–70,000 EUR per year")).toBeVisible();

    await user.clear(getTextbox(t.salary.amounts.advertised.to));

    expect(screen.getByText("from 60,000 EUR per year")).toBeVisible();
  });

  function renderWithPeriodAlone(period: SalaryPeriod) {
    const noAmount = { min: null, max: null };
    renderForm(
      undefined,
      buildApplication({
        salary: {
          advertised: noAmount,
          estimated: noAmount,
          asked: noAmount,
          currency: "EUR",
          period,
        },
      }),
    );
  }

  it.each(["year", "month"] as const)(
    "keeps the salary section closed when it holds no amount, the period %s alone",
    (period) => {
      renderWithPeriodAlone(period);

      expect(getTextbox(t.salary.amounts.advertised.from)).not.toBeVisible();
    },
  );

  it("offers no status or applied date, which change only through transitions", () => {
    renderEdit();

    for (const field of ["status", "appliedAt"] as const) {
      expect(screen.queryByLabelText(t.labels[field])).not.toBeInTheDocument();
    }
  });

  it("sends the whole record of this application and says when it is saved", async () => {
    const { mockUpdate, user } = renderEdit();

    const city = screen.getByRole("combobox", { name: t.labels.city });
    await user.clear(city);
    await user.type(city, "Hamb");
    await user.click(await screen.findByRole("option", { name: /^Hamburg/ }));
    await user.click(getSaveChangesButton());

    expect(await screen.findByText(t.saved)).toBeVisible();
    expect(mockUpdate).toHaveBeenCalledOnce();
    expect(mockUpdate.mock.calls[0]?.[0]).toBe(stored.id);
    expect(mockUpdate.mock.calls[0]?.[1]).toMatchObject({
      companyName: "Globex",
      city: "Hamburg",
      country: "Germany",
      channel: "agency",
      salary: { advertised: { min: 60_000, max: 70_000 }, period: "year" },
      contact: { name: "Jane Doe", email: null },
    });
  });

  it("still saves a stored application that has no applied date", async () => {
    const { mockUpdate, user } = renderForm(
      undefined,
      buildApplication({ status: "applied", appliedAt: null }),
    );

    await user.type(getTextbox(t.labels.companyName), " GmbH");
    await user.click(getSaveChangesButton());

    await vi.waitFor(() => expect(mockUpdate).toHaveBeenCalledOnce());
  });

  it("does not claim a save the server rejected", async () => {
    const { user } = renderEdit(() => Promise.resolve({ invalidFields: ["sourceUrl"] }));

    await user.type(getTextbox(t.labels.sourceUrl), "https://example.com");
    await user.click(getSaveChangesButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.sourceUrl);
    expect(screen.queryByText(t.saved)).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: t.saveChanges })).toBeEnabled();
  });

  it("offers saving only once something differs from the stored record", async () => {
    const { user } = renderEdit();

    expect(getSaveChangesButton()).toBeDisabled();

    await user.type(getTextbox(t.labels.notes), "x");
    expect(getSaveChangesButton()).toBeEnabled();

    await user.type(getTextbox(t.labels.notes), "{Backspace}");
    expect(getSaveChangesButton()).toBeDisabled();
  });

  it("counts an amount typed back to its stored figure as unchanged", async () => {
    const { user } = renderEdit();
    const from = getTextbox(t.salary.amounts.advertised.from);

    await user.clear(from);
    expect(getSaveChangesButton()).toBeEnabled();

    await user.type(from, "60000");
    expect(getSaveChangesButton()).toBeDisabled();
  });

  it("has nothing left to save once the changes are saved", async () => {
    const { user } = renderEdit();

    await user.type(getTextbox(t.labels.notes), "x");
    await user.click(getSaveChangesButton());

    expect(await screen.findByText(t.saved)).toBeVisible();
    expect(await screen.findByRole("button", { name: t.saveChanges })).toBeDisabled();
    expect(getTextbox(t.labels.notes)).toHaveValue("Second round bookedx");
  });
});

describe("ApplicationForm filled in from JSON", () => {
  const pasteText = t.paste;

  async function pasteJson(user: ReturnType<typeof userEvent.setup>, json: unknown) {
    await user.click(screen.getByText(pasteText.title));
    await user.click(getTextbox(pasteText.label));
    await user.paste(typeof json === "string" ? json : JSON.stringify(json));
    await user.click(screen.getByRole("button", { name: pasteText.apply }));
  }

  const pasted = {
    companyName: "Initech",
    positionTitle: "Platform Engineer",
    seniority: "Senior",
    status: "Applied",
    appliedAt: "1 September 2026",
    city: "Hamburg",
    country: "Germany",
    workMode: "Remote",
    channel: "agency",
    source: "LinkedIn",
    sourceUrl: "https://example.com/jobs/1",
    notes: "Cover letter drafted.",
    salary: { advertised: { min: "60,000", max: 70000 }, currency: "€", period: "Monthly" },
    contact: { name: "Jane Doe", email: "jane@example.com" },
  };

  it("fills every field and saves through the normal path", async () => {
    const { mockCreate, user } = renderForm();

    await pasteJson(user, pasted);

    expect(screen.getByRole("status")).toHaveTextContent(pasteText.filled);
    expect(getTextbox(t.labels.companyName)).toHaveValue("Initech");
    expect(screen.getByRole("combobox", { name: t.labels.workMode })).toHaveValue("remote");
    expect(screen.getByLabelText(t.labels.appliedAt)).toHaveValue("2026-09-01");
    expect(screen.getByRole("combobox", { name: t.labels.city })).toHaveValue("Hamburg");
    expect(getTextbox(t.salary.amounts.advertised.from)).toBeVisible();
    expect(getTextbox(t.salary.amounts.advertised.from)).toHaveValue("60000");
    expect(getTextbox(t.contact.labels.name)).toHaveValue("Jane Doe");
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({
      companyName: "Initech",
      positionTitle: "Platform Engineer",
      seniority: "senior",
      status: "applied",
      appliedAt: new Date(2026, 8, 1),
      city: "Hamburg",
      country: "Germany",
      workMode: "remote",
      channel: "agency",
      source: "LinkedIn",
      sourceUrl: "https://example.com/jobs/1",
      notes: "Cover letter drafted.",
      salary: {
        advertised: { min: 60_000, max: 70_000 },
        currency: "EUR",
        period: "month",
      },
      contact: { name: "Jane Doe", email: "jane@example.com", role: null },
    });
  });

  it("marks a value that fits no field with what arrived, and fills every other field", async () => {
    const { user } = renderForm();

    await pasteJson(user, {
      ...pasted,
      workMode: "Full-time",
      contact: { email: "jane at example" },
    });

    expect(screen.getByRole("status")).toHaveTextContent(pasteText.rejected(2));
    const workMode = screen.getByRole("combobox", { name: t.labels.workMode });
    expect(workMode).toHaveValue("");
    expect(workMode).toBeInvalid();
    expect(workMode).toHaveAccessibleDescription(
      expect.stringContaining(pasteText.rejectedValue("“Full-time”")),
    );
    expect(getTextbox(t.contact.labels.email)).toBeVisible();
    expect(getTextbox(t.contact.labels.email)).toHaveValue("");
    expect(getTextbox(t.contact.labels.email)).toHaveAccessibleDescription(
      expect.stringContaining(pasteText.rejectedValue("“jane at example”")),
    );
    expect(getTextbox(t.labels.companyName)).toHaveValue("Initech");
    expect(getTextbox(t.labels.companyName)).toBeValid();
    expect(screen.getByLabelText(t.labels.appliedAt)).toHaveValue("2026-09-01");
    expect(getTextbox(t.salary.amounts.advertised.to)).toHaveValue("70000");

    // Fixing the field by hand clears its mark; the other stays.
    await user.selectOptions(workMode, messages.applications.workMode.hybrid);
    expect(workMode).toBeValid();
    expect(getTextbox(t.contact.labels.email)).toBeInvalid();
  });

  it("refuses to save while a mark remains, and saves once it is left empty on purpose", async () => {
    const { mockCreate, user } = renderForm();

    await pasteJson(user, {
      ...pasted,
      workMode: "Full-time",
      contact: { email: "jane at example" },
    });
    await user.click(getSubmitButton());

    expect(screen.getByText(pasteText.unresolved)).toBeVisible();
    expect(screen.getByRole("combobox", { name: t.labels.workMode })).toHaveFocus();
    expect(mockCreate).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: pasteText.leaveEmptyLabel(t.labels.workMode) }),
    );
    expect(screen.getByRole("combobox", { name: t.labels.workMode })).toBeValid();
    expect(screen.getByRole("combobox", { name: t.labels.workMode })).toHaveFocus();
    await user.click(getSubmitButton());

    expect(getTextbox(t.contact.labels.email)).toHaveFocus();
    expect(mockCreate).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: pasteText.leaveEmptyLabel(t.contact.labels.email) }),
    );
    expect(screen.queryByText(pasteText.unresolved)).not.toBeInTheDocument();
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({
      companyName: "Initech",
      workMode: null,
      contact: { email: null },
    });
  });

  it("leaves a salary amount empty by its row", async () => {
    const { mockCreate, user } = renderForm();

    await pasteJson(user, {
      companyName: "Initech",
      positionTitle: "Engineer",
      salary: { advertised: { min: "plenty", max: "lots" }, asked: { min: 1 } },
    });
    await user.click(getSubmitButton());

    expect(getTextbox(t.salary.amounts.advertised.from)).toHaveFocus();
    await user.click(
      screen.getByRole("button", { name: pasteText.leaveEmptyLabel(t.salary.rows.advertised) }),
    );
    expect(getTextbox(t.salary.amounts.advertised.to)).toBeValid();
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0].salary).toMatchObject({
      advertised: { min: null, max: null },
      asked: { min: 1, max: null },
    });
  });

  it("shows a rejected amount beside its row and the date that could be either day", async () => {
    const { user } = renderForm();

    await pasteJson(user, {
      appliedAt: "09/01/2026",
      salary: { advertised: { min: "plenty" } },
    });

    expect(screen.getByLabelText(t.labels.appliedAt)).toHaveValue("");
    expect(screen.getByLabelText(t.labels.appliedAt)).toHaveAccessibleDescription(
      expect.stringContaining(pasteText.rejectedValue("“09/01/2026”")),
    );
    expect(getTextbox(t.salary.amounts.advertised.from)).toHaveAccessibleDescription(
      expect.stringContaining(pasteText.rejectedValue("“plenty”")),
    );
  });

  it("starts from a new form, so what was typed before gives way", async () => {
    const { user } = renderForm();

    await user.type(getTextbox(t.labels.notes), "Typed by hand");
    await pasteJson(user, { companyName: "Initech" });

    expect(getTextbox(t.labels.companyName)).toHaveValue("Initech");
    expect(getTextbox(t.labels.notes)).toHaveValue("");
  });

  it("lists the keys the format does not know", async () => {
    const { user } = renderForm();

    await pasteJson(user, { companyName: "Initech", employmentType: "Full-time" });

    expect(screen.getByRole("status")).toHaveTextContent(pasteText.unknownKeys(["employmentType"]));
    expect(getTextbox(t.labels.companyName)).toHaveValue("Initech");
  });

  it("says why text that is not one object fills nothing", async () => {
    const { user } = renderForm();

    await pasteJson(user, '{ "companyName": "Initech",');

    expect(getTextbox(pasteText.label)).toBeInvalid();
    expect(getTextbox(pasteText.label)).toHaveAccessibleDescription(
      expect.stringContaining(pasteText.failure.malformed),
    );
    expect(getTextbox(t.labels.companyName)).toHaveValue("");
  });

  it("links to the format", async () => {
    const { user } = renderForm();

    await user.click(screen.getByText(pasteText.title));

    expect(screen.getByRole("link", { name: pasteText.format })).toHaveAttribute(
      "href",
      JSON_FORMAT_HREF,
    );
  });

  it("is not offered when editing", () => {
    renderForm(undefined, buildApplication());

    expect(screen.queryByText(pasteText.title)).not.toBeInTheDocument();
  });

  it("opens a pasted job description for reading and saves it unchanged", async () => {
    const { mockCreate, user } = renderForm();
    const jobDescription = "  ## The role\n\n- Go\n- Kubernetes\n";

    await pasteJson(user, { ...pasted, jobDescription });

    expect(screen.getByRole("tab", { name: t.jobDescription.read })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("heading", { name: "The role" })).toBeVisible();
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({ jobDescription });
  });

  it("marks a job description that is not text, and saves once it is left empty", async () => {
    const { mockCreate, user } = renderForm();

    await pasteJson(user, { ...pasted, jobDescription: { text: "## The role" } });
    await user.click(getSubmitButton());

    const description = getTextbox(t.jobDescription.label);
    expect(description).toBeVisible();
    expect(description).toBeInvalid();
    expect(description).toHaveAccessibleDescription(
      pasteText.rejectedValue(JSON.stringify({ text: "## The role" })),
    );
    expect(description).toHaveFocus();
    expect(mockCreate).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: pasteText.leaveEmptyLabel(t.jobDescription.label) }),
    );

    expect(getTextbox(t.jobDescription.label)).toBeVisible();
    expect(getTextbox(t.jobDescription.label)).toHaveFocus();
    await user.click(getSubmitButton());

    await vi.waitFor(() => expect(mockCreate).toHaveBeenCalledOnce());
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({ jobDescription: null });
  });

  it("keeps a marked job description open while it is typed in", async () => {
    const { user } = renderForm();

    await pasteJson(user, { ...pasted, jobDescription: { text: "## The role" } });
    await user.type(getTextbox(t.jobDescription.label), "R");

    expect(getTextbox(t.jobDescription.label)).toBeVisible();
    expect(getTextbox(t.jobDescription.label)).toHaveFocus();
    expect(getTextbox(t.jobDescription.label)).toBeValid();
  });

  it("fills in a job description that is too long, and asks to shorten it before saving", async () => {
    const { mockCreate, user } = renderForm();

    await pasteJson(user, {
      ...pasted,
      jobDescription: "x".repeat(MAX_JOB_DESCRIPTION_LENGTH + 1),
    });
    await user.click(screen.getByRole("tab", { name: t.jobDescription.edit }));
    await user.click(getSubmitButton());

    const description = getTextbox(t.jobDescription.label);
    expect(description).toHaveValue("x".repeat(MAX_JOB_DESCRIPTION_LENGTH + 1));
    expect(description).toHaveAccessibleDescription(t.jobDescription.error);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

describe("ApplicationForm job description", () => {
  const descriptionText = t.jobDescription;

  // A panel is a group; its title is its own, exactly.
  function getPanel(title: string) {
    const panel = screen
      .getAllByRole("group")
      .find((group) => within(group).queryByText(title) !== null);
    if (panel === undefined) {
      throw new Error(`no panel titled ${title}`);
    }
    return panel;
  }

  function getTab(name: string) {
    return screen.getByRole("tab", { name });
  }

  async function openDescription(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByText(descriptionText.title));
  }

  it("starts closed, even when it holds text", () => {
    renderForm(undefined, buildApplication({ jobDescription: "## The role" }));

    expect(screen.getByText(descriptionText.title)).toBeVisible();
    expect(screen.queryByRole("heading", { name: "The role" })).not.toBeInTheDocument();
  });

  it("offers to add to an empty panel and not to one with data", () => {
    renderForm(
      undefined,
      buildApplication({
        jobDescription: "Text",
        contact: { name: "Jane Doe", role: null, email: null, phone: null, url: null },
      }),
    );

    expect(within(getPanel(descriptionText.title)).queryByText(t.panel.add)).toBeNull();
    expect(within(getPanel(t.contact.title)).queryByText(t.panel.add)).toBeNull();
    expect(within(getPanel(t.salary.title)).getByText(t.panel.add)).toBeInTheDocument();
  });

  it("opens an empty description for editing, with Read inactive until there is text", async () => {
    const { user } = renderForm();

    await openDescription(user);

    expect(screen.getByRole("tablist", { name: descriptionText.viewLabel })).toBeVisible();
    expect(getTab(descriptionText.edit)).toHaveAttribute("aria-selected", "true");
    expect(getTab(descriptionText.read)).toHaveAttribute("aria-disabled", "true");
    expect(getTextbox(descriptionText.label)).toHaveAttribute(
      "placeholder",
      descriptionText.placeholder,
    );

    await user.click(getTab(descriptionText.read));

    expect(getTab(descriptionText.edit)).toHaveAttribute("aria-selected", "true");

    await user.type(getTextbox(descriptionText.label), "**Go**");
    await user.click(getTab(descriptionText.read));

    expect(getTab(descriptionText.read)).toHaveAttribute("aria-selected", "true");
    expect(getTab(descriptionText.read)).not.toHaveAttribute("aria-disabled");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Go");
  });

  it("opens saved text for reading, and switching views changes and saves nothing", async () => {
    const jobDescription = "We build **payments**.";
    const { mockUpdate, user } = renderForm(undefined, buildApplication({ jobDescription }));

    await openDescription(user);

    expect(getTab(descriptionText.read)).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("payments").tagName).toBe("STRONG");

    await user.click(getTab(descriptionText.edit));

    expect(getTextbox(descriptionText.label)).toHaveValue(jobDescription);
    expect(getSaveChangesButton()).toBeDisabled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("moves between the views with the arrow keys", async () => {
    const { user } = renderForm(undefined, buildApplication({ jobDescription: "Text" }));
    await openDescription(user);

    getTab(descriptionText.read).focus();
    await user.keyboard("{ArrowRight}");

    expect(getTab(descriptionText.edit)).toHaveFocus();
    expect(getTab(descriptionText.edit)).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowLeft}");

    expect(getTab(descriptionText.read)).toHaveFocus();
    expect(getTab(descriptionText.read)).toHaveAttribute("aria-selected", "true");
  });

  it("saves the text exactly as typed, whitespace included", async () => {
    const { mockUpdate, user } = renderForm(undefined, buildApplication());
    await openDescription(user);

    await user.type(getTextbox(descriptionText.label), "    code{Enter}");
    await user.click(getSaveChangesButton());

    expect(mockUpdate).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ jobDescription: "    code\n" }),
      undefined,
    );
  });

  it("leaves a description it did not change out of the save", async () => {
    const { mockUpdate, user } = renderForm(undefined, buildApplication({ jobDescription: null }));

    await user.type(getTextbox(t.labels.notes), "Called back");
    await user.click(getSaveChangesButton());

    await vi.waitFor(() => expect(mockUpdate).toHaveBeenCalledOnce());
    expect(mockUpdate.mock.calls[0]?.[1]).toMatchObject({ notes: "Called back" });
    expect(mockUpdate.mock.calls[0]?.[1]).not.toHaveProperty("jobDescription");
  });

  it("sends a cleared description once, and leaves it out of the next save", async () => {
    const { mockUpdate, user } = renderForm(
      undefined,
      buildApplication({ jobDescription: "Text" }),
    );
    await openDescription(user);
    await user.click(getTab(descriptionText.edit));

    await user.clear(getTextbox(descriptionText.label));
    await user.click(getSaveChangesButton());

    expect(await screen.findByText(t.saved)).toBeVisible();
    expect(mockUpdate.mock.calls[0]?.[1]).toHaveProperty("jobDescription", null);

    await user.type(getTextbox(t.labels.notes), "Called back");
    await user.click(getSaveChangesButton());

    await vi.waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(2));
    expect(mockUpdate.mock.calls[1]?.[1]).not.toHaveProperty("jobDescription");
  });

  describe("when the page is refreshed with a description written elsewhere", () => {
    function renderStored(jobDescription: string | null) {
      const stored = buildApplication({ jobDescription });
      const mockUpdate = vi.fn<UpdateApplicationAction>(() =>
        Promise.resolve({ invalidFields: [] }),
      );
      const buildElement = (application: Application) => (
        <ApplicationForm
          application={application}
          update={mockUpdate}
          backHref="/list"
          citySearch={citySearch}
          sourceSearch={sourceSearch}
          documents={[]}
          uploadDocument={vi.fn()}
        />
      );
      const { rerender } = render(buildElement(stored));
      return {
        mockUpdate,
        user: userEvent.setup(),
        refresh: (nextDescription: string | null) =>
          rerender(buildElement({ ...stored, jobDescription: nextDescription })),
      };
    }

    it("shows it in an unchanged field, with nothing to save", async () => {
      const { user, refresh } = renderStored(null);
      await openDescription(user);

      refresh("Written elsewhere");

      expect(getTextbox(descriptionText.label)).toHaveValue("Written elsewhere");
      expect(getSaveChangesButton()).toBeDisabled();
    });

    it("shows it while the text is read, and builds an edit on it", async () => {
      const { mockUpdate, user, refresh } = renderStored("Old text");
      await openDescription(user);

      refresh("New text");

      expect(screen.getByRole("tabpanel")).toHaveTextContent("New text");
      expect(getSaveChangesButton()).toBeDisabled();

      await user.click(getTab(descriptionText.edit));
      await user.type(getTextbox(descriptionText.label), "!");
      await user.click(getSaveChangesButton());

      await vi.waitFor(() => expect(mockUpdate).toHaveBeenCalledOnce());
      expect(mockUpdate.mock.calls[0]?.[1]).toHaveProperty("jobDescription", "New text!");
    });

    it("shows it when it arrives with the save of another field", async () => {
      const { mockUpdate, user, refresh } = renderStored(null);
      let finishSaving: (rejection: ApplicationRejection) => void = () => {};
      mockUpdate.mockImplementation(
        () =>
          new Promise((resolve) => {
            finishSaving = resolve;
          }),
      );
      await openDescription(user);

      await user.type(getTextbox(t.labels.notes), "Called back");
      await user.click(getSaveChangesButton());
      await vi.waitFor(() => expect(mockUpdate).toHaveBeenCalledOnce());
      refresh("Written elsewhere");
      finishSaving({ invalidFields: [] });

      await vi.waitFor(() =>
        expect(getTextbox(descriptionText.label)).toHaveValue("Written elsewhere"),
      );
      expect(getTextbox(t.labels.notes)).toHaveValue("Called back");
      expect(getSaveChangesButton()).toBeDisabled();
    });

    it("keeps the text typed here, and takes the stored one once that is undone", async () => {
      const { user, refresh } = renderStored(null);
      await openDescription(user);
      const field = getTextbox(descriptionText.label);
      await user.type(field, "Mine");

      refresh("Written elsewhere");
      expect(field).toHaveValue("Mine");
      expect(getSaveChangesButton()).toBeEnabled();

      await user.clear(field);
      expect(field).toHaveValue("Written elsewhere");
    });

    it("keeps the text typed while a save runs", async () => {
      let finishSaving: (rejection: ApplicationRejection) => void = () => {};
      const { mockUpdate, user, refresh } = renderStored(null);
      mockUpdate.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishSaving = resolve;
          }),
      );
      await openDescription(user);
      const field = getTextbox(descriptionText.label);
      await user.type(field, "First");
      await user.click(getSaveChangesButton());
      await vi.waitFor(() => expect(mockUpdate).toHaveBeenCalledOnce());
      await user.type(field, " and second");

      refresh("First");
      finishSaving({ invalidFields: [] });

      await vi.waitFor(() => expect(getSaveChangesButton()).toBeEnabled());
      expect(field).toHaveValue("First and second");
      await user.click(getSaveChangesButton());
      await vi.waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(2));
      expect(mockUpdate.mock.calls[1]?.[1]).toHaveProperty("jobDescription", "First and second");
    });
  });

  it("refuses text over the limit, showing it for editing with the error", async () => {
    const { mockCreate, user } = renderForm();
    await fillRequired(user);
    await openDescription(user);
    await user.click(getTextbox(descriptionText.label));
    await user.paste("a".repeat(MAX_JOB_DESCRIPTION_LENGTH + 1));
    await user.click(getTab(descriptionText.read));
    await user.click(screen.getByText(descriptionText.title));

    await user.click(getSubmitButton());

    expect(getTextbox(descriptionText.label)).toBeVisible();
    expect(getTextbox(descriptionText.label)).toBeInvalid();
    expect(getTextbox(descriptionText.label)).toHaveAccessibleDescription(descriptionText.error);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});
