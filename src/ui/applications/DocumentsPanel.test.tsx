import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AttachedVersion } from "@/domain/application/model";
import type { NewDocumentOutcome } from "@/domain/document/model";
import { buildApplication } from "@/test/application.fixture";
import { messages } from "@/ui/messages";
import { ApplicationForm, type UpdateApplicationAction } from "./ApplicationForm";
import type { AttachableDocument } from "./attachable-documents";

const t = messages.applications.form;
const documentsText = t.documents;

function aDocument(
  id: string,
  title: string,
  type: AttachableDocument["type"],
  versionNames: string[] = [],
): AttachableDocument {
  const names = versionNames.length > 0 ? versionNames : [messages.documents.versions.original];
  return {
    id,
    title,
    type,
    uploadedOn: "2 Oct",
    versions: names.map((name, index) => ({
      id: `${id}-v${names.length - index}`,
      name,
      uploadedOn: `${2 + index} Oct 2026`,
      open: `/files/${id}-v${names.length - index}?open`,
    })),
    hasVersions: versionNames.length > 0,
  };
}

// Newest upload first, as the page passes them.
const cv = aDocument("cv", "CV — English", "cv", ["2026-10", "2026-09-ats", "2026-08"]);
const anlagen = aDocument("set", "Anlagen", "attachment_set");
const letter = aDocument("letter", "Anschreiben Kestrel", "cover_letter");
const documents = [cv, anlagen, letter];

const application = buildApplication();

function renderForm(
  options: {
    attached?: AttachedVersion[];
    update?: UpdateApplicationAction;
    upload?: (form: FormData) => Promise<NewDocumentOutcome>;
  } = {},
) {
  const mockUpdate = vi.fn<UpdateApplicationAction>(
    options.update ?? (() => Promise.resolve({ invalidFields: [] })),
  );
  const mockUpload = vi.fn(
    options.upload ??
      (() => Promise.resolve<NewDocumentOutcome>({ failure: null, documentId: "x" })),
  );
  const props: ComponentProps<typeof ApplicationForm> = {
    update: mockUpdate,
    backHref: "/list",
    citySearch: { action: "/api/cities", name: "q" },
    sourceSearch: { action: "/api/sources", name: "q" },
    application,
    documents,
    attached: options.attached ?? [],
    uploadDocument: mockUpload,
  };
  const { rerender } = render(
    <main>
      <ApplicationForm {...props} />
    </main>,
  );
  return {
    mockUpdate,
    upload: mockUpload,
    user: userEvent.setup(),
    showDocuments: (shown: AttachableDocument[]) =>
      rerender(
        <main>
          <ApplicationForm {...props} documents={shown} />
        </main>,
      ),
    showAttached: (attached: AttachedVersion[]) =>
      rerender(
        <main>
          <ApplicationForm {...props} attached={attached} />
        </main>,
      ),
  };
}

function getPanel() {
  return screen.getByRole("group", { name: documentsText.title });
}

function getDocumentField() {
  return screen.getByRole("combobox", { name: documentsText.document });
}

function getAttachedTitles() {
  const list = screen.queryByRole("list", { name: documentsText.listLabel });
  return list
    ? within(list)
        .getAllByRole("listitem")
        .map((item) => within(item).getByRole("link").textContent)
    : [];
}

function getSaveChangesButton() {
  return screen.getByRole("button", { name: t.saveChanges });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("the documents panel", () => {
  it("says nothing is attached yet, and Save changes stays off", () => {
    renderForm();

    expect(within(getPanel()).getByText(documentsText.empty)).toBeVisible();
    expect(screen.queryByRole("list", { name: documentsText.listLabel })).not.toBeInTheDocument();
    expect(getSaveChangesButton()).toBeDisabled();
  });

  it("adds a document from the keyboard: type, ↓, Enter, Enter, at its current version", async () => {
    const { user, mockUpdate } = renderForm();

    await user.type(getDocumentField(), "anlagen");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(getDocumentField()).toHaveValue("Anlagen");
    expect(getDocumentField()).toHaveAttribute("aria-expanded", "false");
    await user.keyboard("{Enter}");

    expect(getAttachedTitles()).toEqual(["Anlagen"]);
    expect(within(getPanel()).getByText(documentsText.count(1))).toBeVisible();
    expect(getDocumentField()).toHaveValue("");
    expect(getDocumentField()).toHaveFocus();

    // A CV with versions is attached at its newest.
    await user.type(getDocumentField(), "cv");
    await user.keyboard("{ArrowDown}{Enter}{Enter}");
    expect(getAttachedTitles()).toEqual(["Anlagen", "CV — English"]);
    expect(screen.getByRole("button", { name: documentsText.version(cv.title) })).toHaveTextContent(
      "2026-10",
    );

    expect(getSaveChangesButton()).toBeEnabled();
    await user.click(getSaveChangesButton());
    expect(mockUpdate).toHaveBeenCalledWith(application.id, expect.anything(), ["set-v1", "cv-v3"]);
    expect(await screen.findByRole("button", { name: t.saveChanges })).toBeDisabled();
  });

  it("lists every document newest first, attached ones dimmed and skipped by the arrow keys", async () => {
    const { user } = renderForm({ attached: [{ documentId: "cv", versionId: "cv-v1" }] });

    await user.click(getDocumentField());
    const options = within(
      screen.getByRole("listbox", { name: documentsText.options }),
    ).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      `${messages.documents.type.cv}${cv.title}${documentsText.attached}`,
      `${messages.documents.type.attachment_set}Anlagen2 Oct`,
      `${messages.documents.type.cover_letter}Anschreiben Kestrel2 Oct`,
      documentsText.uploadAndAttach,
    ]);
    expect(options[0]).toHaveAttribute("aria-disabled", "true");

    await user.keyboard("{ArrowDown}");
    expect(getDocumentField()).toHaveAttribute("aria-activedescendant", options[1]?.id);
    await user.click(options[0] as HTMLElement);
    expect(getDocumentField()).toHaveValue("");
  });

  it("narrows the list by type and by the typed title, and says when nothing matches", async () => {
    const { user } = renderForm();

    await user.selectOptions(
      screen.getByRole("combobox", { name: documentsText.type }),
      messages.documents.type.cover_letter,
    );
    expect(getDocumentField()).toHaveAttribute(
      "placeholder",
      documentsText.placeholder.cover_letter,
    );
    await user.click(getDocumentField());
    expect(
      within(screen.getByRole("listbox", { name: documentsText.options })).getAllByRole("option"),
    ).toHaveLength(2);

    await user.type(getDocumentField(), "nordlicht");
    expect(screen.getByText(documentsText.nothingMatches("nordlicht"))).toBeVisible();
  });

  it("keeps the type after adding, and clears the field on a second Escape", async () => {
    const { user } = renderForm();
    const type = screen.getByRole("combobox", { name: documentsText.type });

    await user.selectOptions(type, messages.documents.type.cover_letter);
    await user.type(getDocumentField(), "kestrel");
    await user.keyboard("{ArrowDown}{Enter}");
    await user.click(screen.getByRole("button", { name: documentsText.add }));
    expect(type).toHaveValue("cover_letter");

    await user.type(getDocumentField(), "x");
    await user.keyboard("{Escape}");
    expect(getDocumentField()).toHaveAttribute("aria-expanded", "false");
    expect(getDocumentField()).toHaveValue("x");
    await user.keyboard("{Escape}");
    expect(getDocumentField()).toHaveValue("");
  });

  it("changes the version sent from the menu, and saves that version", async () => {
    const { user, mockUpdate } = renderForm({
      attached: [{ documentId: "cv", versionId: "cv-v1" }],
    });
    const versionButton = screen.getByRole("button", { name: documentsText.version(cv.title) });
    expect(versionButton).toHaveTextContent("2026-08");
    expect(
      screen.getByRole("link", { name: messages.documents.open(cv.title, "2026-08") }),
    ).toHaveAttribute("href", "/files/cv-v1?open");

    await user.click(versionButton);
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitemradio", { name: /2026-08/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await user.click(within(menu).getByRole("menuitemradio", { name: /2026-09-ats/ }));

    expect(versionButton).toHaveTextContent("2026-09-ats");
    expect(getSaveChangesButton()).toBeEnabled();
    await user.click(getSaveChangesButton());
    expect(mockUpdate).toHaveBeenCalledWith(application.id, expect.anything(), ["cv-v2"]);
  });

  it("names no version for a document without versions to tell apart", () => {
    renderForm({ attached: [{ documentId: "set", versionId: "set-v1" }] });

    expect(
      screen.getByRole("link", { name: messages.documents.open("Anlagen", null) }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: documentsText.version("Anlagen") }),
    ).not.toBeInTheDocument();
  });

  it("removes a document at once, which counts as a change to save", async () => {
    const { user, mockUpdate } = renderForm({
      attached: [
        { documentId: "set", versionId: "set-v1" },
        { documentId: "letter", versionId: "letter-v1" },
      ],
    });
    expect(getSaveChangesButton()).toBeDisabled();

    await user.click(screen.getByRole("button", { name: documentsText.remove("Anlagen") }));

    expect(getAttachedTitles()).toEqual(["Anschreiben Kestrel"]);
    await user.click(getSaveChangesButton());
    expect(mockUpdate).toHaveBeenCalledWith(application.id, expect.anything(), ["letter-v1"]);
  });

  it("leaves the stored attachments alone when only a field was changed", async () => {
    const { user, mockUpdate } = renderForm({
      attached: [{ documentId: "cv", versionId: "cv-v1" }],
    });

    await user.type(screen.getByRole("textbox", { name: t.labels.notes }), "Called back");
    await user.click(getSaveChangesButton());

    expect(mockUpdate).toHaveBeenCalledWith(application.id, expect.anything(), undefined);
  });

  it("shows what was attached elsewhere once the page is refreshed, and keeps it on saving", async () => {
    const { user, mockUpdate, showAttached } = renderForm();

    showAttached([{ documentId: "letter", versionId: "letter-v1" }]);

    expect(getAttachedTitles()).toEqual(["Anschreiben Kestrel"]);
    expect(getSaveChangesButton()).toBeDisabled();
    await user.type(getDocumentField(), "anlagen");
    await user.keyboard("{ArrowDown}{Enter}{Enter}");
    await user.click(getSaveChangesButton());
    expect(mockUpdate).toHaveBeenCalledWith(application.id, expect.anything(), [
      "letter-v1",
      "set-v1",
    ]);
  });

  it("keeps an unsaved change to the attachments when the page is refreshed", async () => {
    const { user, showAttached } = renderForm();
    await user.type(getDocumentField(), "anlagen");
    await user.keyboard("{ArrowDown}{Enter}{Enter}");

    showAttached([{ documentId: "letter", versionId: "letter-v1" }]);

    expect(getAttachedTitles()).toEqual(["Anlagen"]);
    expect(getSaveChangesButton()).toBeEnabled();
  });

  it("uploads from the list's last item and attaches the new document once the page lists it", async () => {
    const { user, upload, showDocuments } = renderForm({
      upload: () => Promise.resolve({ failure: null, documentId: "fresh" }),
    });

    await user.click(getDocumentField());
    await user.keyboard("{ArrowUp}{Enter}");
    const dialog = screen.getByRole("dialog", { name: messages.documents.uploadDialog.title });
    await user.upload(
      within(dialog).getByLabelText(messages.documents.form.file),
      new File(["%PDF-1.7"], "zeugnis.pdf", { type: "application/pdf" }),
    );
    await user.click(within(dialog).getByRole("button", { name: messages.documents.form.submit }));

    expect(upload).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(getAttachedTitles()).toEqual([]);

    showDocuments([aDocument("fresh", "Zeugnis", "reference"), ...documents]);
    expect(getAttachedTitles()).toEqual(["Zeugnis"]);
    expect(getSaveChangesButton()).toBeEnabled();
  });

  it("says why when the server refuses the attachments", async () => {
    const { user } = renderForm({
      update: () => Promise.resolve({ invalidFields: ["attachments"] }),
    });

    await user.type(getDocumentField(), "anlagen");
    await user.keyboard("{ArrowDown}{Enter}{Enter}");
    await user.click(getSaveChangesButton());

    expect(await screen.findByText(documentsText.refused)).toBeVisible();
  });
});
