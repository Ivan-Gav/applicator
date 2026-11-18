import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApplicationRejection, CreateApplication } from "@/domain/application/schema";
import { anApplication } from "@/test/application.fixture";
import { aDocument } from "@/test/document.fixture";
import { ApplicationActions } from "@/ui/applications/ApplicationActions";
import { ApplicationForm } from "@/ui/applications/ApplicationForm";
import { StatusTag } from "@/ui/applications/StatusTag";
import { DocumentList, type DocumentListActions } from "@/ui/documents/DocumentList";
import { messages } from "@/ui/messages";
import { DemoBand } from "./DemoBand";
import { ReadOnlyProvider } from "./ReadOnlyProvider";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const r = messages.readOnly;
const a = messages.applications;
const d = messages.documents;
const repositoryHref = "https://github.com/example/applicator";
const application = anApplication({ companyName: "Acme", positionTitle: "Engineer" });
const name = a.name(application);

afterEach(() => {
  vi.clearAllMocks();
});

function renderAs(readOnly: boolean, ui: ReactNode) {
  render(
    <ReadOnlyProvider readOnly={readOnly} repositoryHref={repositoryHref}>
      <main>{ui}</main>
    </ReadOnlyProvider>,
  );
  return { user: userEvent.setup() };
}

function explanation() {
  return screen.getByRole("dialog", { name: r.title });
}

function noExplanation() {
  return screen.queryByRole("dialog", { name: r.title });
}

function rowActions() {
  return {
    archive: vi.fn(() => Promise.resolve()),
    unarchive: vi.fn(() => Promise.resolve()),
    delete: vi.fn(() => Promise.resolve()),
  };
}

function renderRowActions(readOnly: boolean, archived = false) {
  const actions = rowActions();
  const { user } = renderAs(
    readOnly,
    <ApplicationActions application={{ id: application.id, name, archived }} actions={actions} />,
  );
  return { actions, user };
}

function renderForm(readOnly: boolean, editing: boolean) {
  const save = vi.fn<
    (input: CreateApplication, attached: string[]) => Promise<ApplicationRejection>
  >(() => Promise.resolve({ invalidFields: [] }));
  const upload = vi.fn(() => Promise.resolve({ failure: null, documentId: "x" } as const));
  const { user } = renderAs(
    readOnly,
    <ApplicationForm
      save={save}
      backHref="/list"
      citySearch={{ action: "/api/cities", name: "q" }}
      sourceSearch={{ action: "/api/sources", name: "q" }}
      application={editing ? application : undefined}
      documents={[]}
      uploadDocument={upload}
    />,
  );
  return { save, upload, user };
}

function renderDocuments(readOnly: boolean) {
  const document = aDocument({ title: "CV" });
  const actions = {
    upload: vi.fn<DocumentListActions["upload"]>(() =>
      Promise.resolve({ failure: null, documentId: "d-new" }),
    ),
    addVersion: vi.fn<DocumentListActions["addVersion"]>(() => Promise.resolve({ failure: null })),
    rename: vi.fn<DocumentListActions["rename"]>(() => Promise.resolve(true)),
    delete: vi.fn<DocumentListActions["delete"]>(() => Promise.resolve(null)),
  };
  const { user } = renderAs(
    readOnly,
    <DocumentList
      documents={[document]}
      controls={null}
      sorting={{
        title: { href: "/d", direction: null },
        type: { href: "/d", direction: null },
        language: { href: "/d", direction: null },
        uploaded: { href: "/d", direction: null },
      }}
      nothingMatches={false}
      showMoreHref={null}
      fileHref={(versionId) => `/files/${versionId}`}
      fileOpenHref={(versionId) => `/files/${versionId}?open`}
      uses={[]}
      applicationHref={(id) => `/applications/${id}`}
      timeZone="Europe/Berlin"
      actions={actions}
    />,
  );
  return { actions, user, title: document.title };
}

describe("the read-only explanation", () => {
  it("takes focus, links to the repository, and gives focus back on Got it", async () => {
    const { user } = renderRowActions(true);
    const archive = screen.getByRole("button", { name: a.actions.label(a.actions.archive, name) });

    await user.click(archive);

    expect(explanation()).toHaveFocus();
    expect(explanation()).toHaveAccessibleDescription(r.description);
    expect(within(explanation()).getByRole("link", { name: r.viewOnGithub })).toHaveAttribute(
      "href",
      repositoryHref,
    );
    await user.click(within(explanation()).getByRole("button", { name: r.gotIt }));
    expect(noExplanation()).not.toBeInTheDocument();
    expect(archive).toHaveFocus();
  });

  it("closes on Escape, giving focus back, and on a click outside", async () => {
    const { user } = renderRowActions(true);
    const archive = screen.getByRole("button", { name: a.actions.label(a.actions.archive, name) });

    await user.click(archive);
    await user.keyboard("{Escape}");
    expect(noExplanation()).not.toBeInTheDocument();
    expect(archive).toHaveFocus();

    await user.click(archive);
    await user.click(document.body);
    expect(noExplanation()).not.toBeInTheDocument();
  });

  it("is open at one control at a time", async () => {
    const { user } = renderRowActions(true);

    await user.click(
      screen.getByRole("button", { name: a.actions.label(a.actions.archive, name) }),
    );
    await user.click(screen.getByRole("button", { name: a.actions.label(a.actions.delete, name) }));

    expect(screen.getAllByRole("dialog", { name: r.title })).toHaveLength(1);
  });
});

describe("the demo band", () => {
  it("toggles the explanation and leaves the demo", async () => {
    const leave = vi.fn(() => Promise.resolve());
    const { user } = renderAs(true, <DemoBand leave={leave} />);
    const band = screen.getByRole("button", { name: new RegExp(r.band.mode) });

    expect(band).toHaveAttribute("aria-haspopup", "dialog");
    expect(band).toHaveAttribute("aria-expanded", "false");
    await user.click(band);
    expect(explanation()).toBeVisible();
    expect(band).toHaveAttribute("aria-expanded", "true");
    await user.click(band);
    expect(noExplanation()).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: r.band.leave }));
    expect(leave).toHaveBeenCalledOnce();
  });
});

describe("on the applications list, for a read-only user", () => {
  it("opens the status menu, and explains instead of changing the status", async () => {
    const changeStatus = vi.fn(() => Promise.resolve(null));
    const { user } = renderAs(
      true,
      <StatusTag application={application} changeStatus={changeStatus} />,
    );
    const tag = screen.getByRole("button", {
      name: a.statusChange.trigger(a.status[application.status], name),
    });

    await user.click(tag);
    await user.click(within(screen.getByRole("menu")).getAllByRole("menuitem")[0] as HTMLElement);

    expect(await screen.findByRole("dialog", { name: r.title })).toHaveFocus();
    expect(changeStatus).not.toHaveBeenCalled();
    await user.click(within(explanation()).getByRole("button", { name: r.gotIt }));
    expect(tag).toHaveFocus();
  });

  it.each([
    ["Archive", false, a.actions.archive],
    ["Restore", true, a.actions.unarchive],
  ])("explains instead of %s", async (_, archived, action) => {
    const { actions, user } = renderRowActions(true, archived);

    await user.click(screen.getByRole("button", { name: a.actions.label(action, name) }));

    expect(explanation()).toBeVisible();
    expect(actions.archive).not.toHaveBeenCalled();
    expect(actions.unarchive).not.toHaveBeenCalled();
  });

  it("explains instead of opening the delete confirmation", async () => {
    const { actions, user } = renderRowActions(true);

    await user.click(screen.getByRole("button", { name: a.actions.label(a.actions.delete, name) }));

    expect(explanation()).toBeVisible();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(actions.delete).not.toHaveBeenCalled();
  });
});

describe("on the application form, for a read-only user", () => {
  it.each([
    ["Create", false, a.form.submit],
    ["Save changes", true, a.form.saveChanges],
  ])(
    "lets every field be typed in, and %s explains instead of saving",
    async (_, editing, label) => {
      const { save, user } = renderForm(true, editing);

      const company = screen.getByRole("textbox", { name: a.form.labels.companyName });
      await user.clear(company);
      await user.type(company, "Acme");
      await user.clear(screen.getByRole("textbox", { name: a.form.labels.positionTitle }));
      await user.type(screen.getByRole("textbox", { name: a.form.labels.positionTitle }), "Lead");
      await user.click(screen.getByRole("button", { name: label }));

      expect(explanation()).toBeVisible();
      expect(save).not.toHaveBeenCalled();
    },
  );

  it("still shows what is missing before anything would be saved", async () => {
    const { user } = renderForm(true, false);

    await user.click(screen.getByRole("button", { name: a.form.submit }));

    expect(screen.getByText(a.form.errors.companyName)).toBeVisible();
    expect(noExplanation()).not.toBeInTheDocument();
  });

  it("explains at the document field instead of opening the upload", async () => {
    const { upload, user } = renderForm(true, true);
    const field = screen.getByRole("combobox", { name: a.form.documents.document });

    await user.click(field);
    await user.click(screen.getByRole("option", { name: a.form.documents.uploadAndAttach }));

    expect(explanation()).toBeVisible();
    expect(screen.queryByRole("dialog", { name: d.uploadDialog.title })).not.toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(field).toHaveFocus();
  });
});

describe("on the documents page, for a read-only user", () => {
  it("explains instead of opening the upload", async () => {
    const { actions, user } = renderDocuments(true);

    await user.click(screen.getByRole("button", { name: d.upload }));

    expect(explanation()).toBeVisible();
    expect(screen.queryByRole("dialog", { name: d.uploadDialog.title })).not.toBeInTheDocument();
    expect(actions.upload).not.toHaveBeenCalled();
  });

  it.each([[d.actions.addVersion], [d.actions.rename], [d.actions.delete]])(
    "explains instead of opening %s",
    async (action) => {
      const { user, title } = renderDocuments(true);

      await user.click(screen.getByRole("button", { name: d.actions.label(action, title) }));

      expect(explanation()).toBeVisible();
      expect(screen.queryAllByRole("dialog")).toHaveLength(1);
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    },
  );

  it("still downloads files", () => {
    const { title } = renderDocuments(true);

    expect(
      screen.getByRole("link", { name: d.actions.label(d.actions.download, title) }),
    ).toHaveAttribute("href", expect.stringContaining("/files/"));
  });
});

describe("for a user who may write", () => {
  it("changes the status at once, with no explanation", async () => {
    const changeStatus = vi.fn(() => Promise.resolve(null));
    const { user } = renderAs(
      false,
      <StatusTag application={application} changeStatus={changeStatus} />,
    );

    await user.click(
      screen.getByRole("button", {
        name: a.statusChange.trigger(a.status[application.status], name),
      }),
    );
    await user.click(within(screen.getByRole("menu")).getAllByRole("menuitem")[0] as HTMLElement);

    expect(changeStatus).toHaveBeenCalledOnce();
    expect(noExplanation()).not.toBeInTheDocument();
  });

  it("archives and opens the delete confirmation", async () => {
    const { actions, user } = renderRowActions(false);

    await user.click(
      screen.getByRole("button", { name: a.actions.label(a.actions.archive, name) }),
    );
    await user.click(screen.getByRole("button", { name: a.actions.label(a.actions.delete, name) }));

    expect(actions.archive).toHaveBeenCalledWith(application.id);
    expect(screen.getByRole("alertdialog", { name: a.deleteDialog.title })).toBeVisible();
    expect(noExplanation()).not.toBeInTheDocument();
  });

  it("saves the form", async () => {
    const { save, user } = renderForm(false, false);

    await user.type(screen.getByRole("textbox", { name: a.form.labels.companyName }), "Acme");
    await user.type(screen.getByRole("textbox", { name: a.form.labels.positionTitle }), "Lead");
    await user.click(screen.getByRole("button", { name: a.form.submit }));

    expect(save).toHaveBeenCalledOnce();
    expect(noExplanation()).not.toBeInTheDocument();
  });

  it("opens the upload dialog on the documents page", async () => {
    const { user } = renderDocuments(false);

    await user.click(screen.getByRole("button", { name: d.upload }));

    expect(screen.getByRole("dialog", { name: d.uploadDialog.title })).toBeVisible();
    expect(noExplanation()).not.toBeInTheDocument();
  });
});
