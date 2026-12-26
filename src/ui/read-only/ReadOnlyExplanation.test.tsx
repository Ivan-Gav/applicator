import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApplication } from "@/test/application.fixture";
import { buildDocument } from "@/test/document.fixture";
import { ApplicationActions } from "@/ui/applications/ApplicationActions";
import {
  ApplicationForm,
  type CreateApplicationAction,
  type UpdateApplicationAction,
} from "@/ui/applications/ApplicationForm";
import { ApplicationSelectionProvider } from "@/ui/applications/ApplicationSelectionProvider";
import { type ApplicationBulkActions, SelectionBar } from "@/ui/applications/SelectionBar";
import { SelectRowCheckbox } from "@/ui/applications/SelectRowCheckbox";
import { StatusTag } from "@/ui/applications/StatusTag";
import { DocumentList, type DocumentListActions } from "@/ui/documents/DocumentList";
import { messages } from "@/ui/messages";
import { DemoBand } from "./DemoBand";
import { ReadOnlyProvider } from "./ReadOnlyProvider";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const readOnlyText = messages.readOnly;
const applicationsText = messages.applications;
const documentsText = messages.documents;
const REPOSITORY_HREF = "https://github.com/example/applicator";
const application = buildApplication({ companyName: "Acme", positionTitle: "Engineer" });
const name = applicationsText.name(application);

afterEach(() => {
  vi.clearAllMocks();
});

function renderAs(isReadOnly: boolean, ui: ReactNode) {
  render(
    <ReadOnlyProvider isReadOnly={isReadOnly} repositoryHref={REPOSITORY_HREF}>
      <main>{ui}</main>
    </ReadOnlyProvider>,
  );
  return { user: userEvent.setup() };
}

function getExplanation() {
  return screen.getByRole("dialog", { name: readOnlyText.title });
}

function queryExplanation() {
  return screen.queryByRole("dialog", { name: readOnlyText.title });
}

function getRowActions() {
  return {
    archive: vi.fn(() => Promise.resolve()),
    unarchive: vi.fn(() => Promise.resolve()),
    delete: vi.fn(() => Promise.resolve()),
  };
}

function renderRowActions(isReadOnly: boolean, isArchived = false) {
  const actions = getRowActions();
  const { user } = renderAs(
    isReadOnly,
    <ApplicationActions
      application={{ id: application.id, name, isArchived: isArchived }}
      actions={actions}
    />,
  );
  return { actions, user };
}

function renderForm(isReadOnly: boolean, isEditing: boolean) {
  const mockCreate = vi.fn<CreateApplicationAction>(() => Promise.resolve({ invalidFields: [] }));
  const mockUpdate = vi.fn<UpdateApplicationAction>(() => Promise.resolve({ invalidFields: [] }));
  const target = isEditing ? { application, update: mockUpdate } : { create: mockCreate };
  const mockUpload = vi.fn(() => Promise.resolve({ failure: null, documentId: "x" } as const));
  const { user } = renderAs(
    isReadOnly,
    <ApplicationForm
      {...target}
      backHref="/list"
      citySearch={{ action: "/api/cities", name: "q" }}
      sourceSearch={{ action: "/api/sources", name: "q" }}
      documents={[]}
      uploadDocument={mockUpload}
    />,
  );
  return { save: isEditing ? mockUpdate : mockCreate, upload: mockUpload, user };
}

function renderDocuments(isReadOnly: boolean) {
  const document = buildDocument({ title: "CV" });
  const actions = {
    upload: vi.fn<DocumentListActions["upload"]>(() =>
      Promise.resolve({ failure: null, documentId: "d-new" }),
    ),
    addVersion: vi.fn<DocumentListActions["addVersion"]>(() => Promise.resolve({ failure: null })),
    rename: vi.fn<DocumentListActions["rename"]>(() => Promise.resolve(true)),
    delete: vi.fn<DocumentListActions["delete"]>(() => Promise.resolve(null)),
  };
  const { user } = renderAs(
    isReadOnly,
    <DocumentList
      documents={[document]}
      controls={null}
      sorting={{
        title: { href: "/d", direction: null },
        type: { href: "/d", direction: null },
        language: { href: "/d", direction: null },
        uploaded: { href: "/d", direction: null },
      }}
      sortOptions={[]}
      isFilteredToNothing={false}
      showMoreHref={null}
      fileHref={(versionId) => `/files/${versionId}`}
      fileOpenHref={(versionId) => `/files/${versionId}?open`}
      uses={[]}
      applicationHref={(id) => `/applications/${id}`}
      timeZone="Europe/Berlin"
      now={new Date()}
      actions={actions}
    />,
  );
  return { actions, user, title: document.title };
}

describe("the read-only explanation", () => {
  it("takes focus, links to the repository, and gives focus back on Got it", async () => {
    const { user } = renderRowActions(true);
    const archive = screen.getByRole("button", {
      name: applicationsText.actions.label(applicationsText.actions.archive, name),
    });

    await user.click(archive);

    expect(getExplanation()).toHaveFocus();
    expect(getExplanation()).toHaveAccessibleDescription(readOnlyText.description);
    expect(
      within(getExplanation()).getByRole("link", { name: readOnlyText.viewOnGithub }),
    ).toHaveAttribute("href", REPOSITORY_HREF);
    await user.click(within(getExplanation()).getByRole("button", { name: readOnlyText.gotIt }));
    expect(queryExplanation()).not.toBeInTheDocument();
    expect(archive).toHaveFocus();
  });

  it("closes on Escape, giving focus back, and on a click outside", async () => {
    const { user } = renderRowActions(true);
    const archive = screen.getByRole("button", {
      name: applicationsText.actions.label(applicationsText.actions.archive, name),
    });

    await user.click(archive);
    await user.keyboard("{Escape}");
    expect(queryExplanation()).not.toBeInTheDocument();
    expect(archive).toHaveFocus();

    await user.click(archive);
    await user.click(document.body);
    expect(queryExplanation()).not.toBeInTheDocument();
  });

  it("is open at one control at a time", async () => {
    const { user } = renderRowActions(true);

    await user.click(
      screen.getByRole("button", {
        name: applicationsText.actions.label(applicationsText.actions.archive, name),
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: applicationsText.actions.label(applicationsText.actions.delete, name),
      }),
    );

    expect(screen.getAllByRole("dialog", { name: readOnlyText.title })).toHaveLength(1);
  });
});

describe("the demo band", () => {
  it("toggles the explanation and leaves the demo", async () => {
    const mockLeave = vi.fn(() => Promise.resolve());
    const { user } = renderAs(true, <DemoBand leave={mockLeave} />);
    const band = screen.getByRole("button", { name: new RegExp(readOnlyText.band.mode) });

    expect(band).toHaveAttribute("aria-haspopup", "dialog");
    expect(band).toHaveAttribute("aria-expanded", "false");
    await user.click(band);
    expect(getExplanation()).toBeVisible();
    expect(band).toHaveAttribute("aria-expanded", "true");
    await user.click(band);
    expect(queryExplanation()).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: readOnlyText.band.leave }));
    expect(mockLeave).toHaveBeenCalledOnce();
  });
});

describe("on the applications list, for a read-only user", () => {
  it("opens the status menu, and explains instead of changing the status", async () => {
    const mockChangeStatus = vi.fn(() => Promise.resolve(null));
    const { user } = renderAs(
      true,
      <StatusTag
        application={{ id: application.id, name, status: application.status }}
        changeStatus={mockChangeStatus}
      />,
    );
    const tag = screen.getByRole("button", {
      name: applicationsText.statusChange.trigger(
        applicationsText.status[application.status],
        name,
      ),
    });

    await user.click(tag);
    await user.click(within(screen.getByRole("menu")).getAllByRole("menuitem")[0] as HTMLElement);

    expect(await screen.findByRole("dialog", { name: readOnlyText.title })).toHaveFocus();
    expect(mockChangeStatus).not.toHaveBeenCalled();
    await user.click(within(getExplanation()).getByRole("button", { name: readOnlyText.gotIt }));
    expect(tag).toHaveFocus();
  });

  it.each([
    ["Archive", false, applicationsText.actions.archive],
    ["Restore", true, applicationsText.actions.unarchive],
  ])("explains instead of %s", async (_, isArchived, action) => {
    const { actions, user } = renderRowActions(true, isArchived);

    await user.click(
      screen.getByRole("button", { name: applicationsText.actions.label(action, name) }),
    );

    expect(getExplanation()).toBeVisible();
    expect(actions.archive).not.toHaveBeenCalled();
    expect(actions.unarchive).not.toHaveBeenCalled();
  });

  it("explains instead of opening the delete confirmation", async () => {
    const { actions, user } = renderRowActions(true);

    await user.click(
      screen.getByRole("button", {
        name: applicationsText.actions.label(applicationsText.actions.delete, name),
      }),
    );

    expect(getExplanation()).toBeVisible();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(actions.delete).not.toHaveBeenCalled();
  });
});

describe("on the selection bar, for a read-only user", () => {
  const selectionText = applicationsText.selection;

  // One row ticked, so the bar shows.
  async function renderSelectionBar() {
    const bulkActions = {
      changeStatus: vi.fn<ApplicationBulkActions["changeStatus"]>(),
      archive: vi.fn<ApplicationBulkActions["archive"]>(),
      unarchive: vi.fn<ApplicationBulkActions["unarchive"]>(),
      delete: vi.fn<ApplicationBulkActions["delete"]>(),
    };
    const { user } = renderAs(
      true,
      <ApplicationSelectionProvider
        scope="/list"
        shownIds={[application.id]}
        allMatching={[application]}
      >
        <SelectRowCheckbox id={application.id} name={name} />
        <SelectionBar isArchived={false} actions={bulkActions} />
      </ApplicationSelectionProvider>,
    );
    await user.click(screen.getByRole("checkbox", { name: selectionText.row(name) }));
    return { bulkActions, user };
  }

  it("opens the status menu, and explains instead of changing the status", async () => {
    const { bulkActions, user } = await renderSelectionBar();
    const trigger = screen.getByRole("button", { name: selectionText.changeStatus });

    await user.click(trigger);
    await user.click(within(screen.getByRole("menu")).getAllByRole("menuitem")[0] as HTMLElement);

    expect(await screen.findByRole("dialog", { name: readOnlyText.title })).toHaveFocus();
    expect(bulkActions.changeStatus).not.toHaveBeenCalled();
    await user.click(within(getExplanation()).getByRole("button", { name: readOnlyText.gotIt }));
    expect(trigger).toHaveFocus();
  });

  it("explains instead of archiving", async () => {
    const { bulkActions, user } = await renderSelectionBar();

    await user.click(screen.getByRole("button", { name: selectionText.archive }));

    expect(getExplanation()).toBeVisible();
    expect(bulkActions.archive).not.toHaveBeenCalled();
  });

  it("explains instead of opening the delete confirmation", async () => {
    const { bulkActions, user } = await renderSelectionBar();

    await user.click(screen.getByRole("button", { name: selectionText.delete }));

    expect(getExplanation()).toBeVisible();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(bulkActions.delete).not.toHaveBeenCalled();
  });

  it("still selects, and every action stays enabled", async () => {
    await renderSelectionBar();

    for (const action of [
      selectionText.changeStatus,
      selectionText.archive,
      selectionText.delete,
    ]) {
      expect(screen.getByRole("button", { name: action })).toBeEnabled();
    }
  });
});

describe("on the application form, for a read-only user", () => {
  it.each([
    ["Create", false, applicationsText.form.submit],
    ["Save changes", true, applicationsText.form.saveChanges],
  ])(
    "lets every field be typed in, and %s explains instead of saving",
    async (_, isEditing, label) => {
      const { save, user } = renderForm(true, isEditing);

      const company = screen.getByRole("textbox", {
        name: applicationsText.form.labels.companyName,
      });
      await user.clear(company);
      await user.type(company, "Acme");
      await user.clear(
        screen.getByRole("textbox", { name: applicationsText.form.labels.positionTitle }),
      );
      await user.type(
        screen.getByRole("textbox", { name: applicationsText.form.labels.positionTitle }),
        "Lead",
      );
      await user.click(screen.getByRole("button", { name: label }));

      expect(getExplanation()).toBeVisible();
      expect(save).not.toHaveBeenCalled();
    },
  );

  it("still shows what is missing before anything would be saved", async () => {
    const { user } = renderForm(true, false);

    await user.click(screen.getByRole("button", { name: applicationsText.form.submit }));

    expect(screen.getByText(applicationsText.form.errors.companyName)).toBeVisible();
    expect(queryExplanation()).not.toBeInTheDocument();
  });

  it("explains at the document field instead of opening the upload", async () => {
    const { upload, user } = renderForm(true, true);
    const field = screen.getByRole("combobox", { name: applicationsText.form.documents.document });

    await user.click(field);
    await user.click(
      screen.getByRole("option", { name: applicationsText.form.documents.uploadAndAttach }),
    );

    expect(getExplanation()).toBeVisible();
    expect(
      screen.queryByRole("dialog", { name: documentsText.uploadDialog.title }),
    ).not.toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(field).toHaveFocus();
  });
});

describe("on the documents page, for a read-only user", () => {
  it("explains instead of opening the upload", async () => {
    const { actions, user } = renderDocuments(true);

    await user.click(screen.getByRole("button", { name: documentsText.upload }));

    expect(getExplanation()).toBeVisible();
    expect(
      screen.queryByRole("dialog", { name: documentsText.uploadDialog.title }),
    ).not.toBeInTheDocument();
    expect(actions.upload).not.toHaveBeenCalled();
  });

  it.each([
    [documentsText.actions.addVersion],
    [documentsText.actions.rename],
    [documentsText.actions.delete],
  ])("explains instead of opening %s", async (action) => {
    const { user, title } = renderDocuments(true);

    // The table row's; the card holds the same controls.
    await user.click(
      within(screen.getByRole("table")).getByRole("button", {
        name: documentsText.actions.label(action, title),
      }),
    );

    expect(getExplanation()).toBeVisible();
    expect(screen.queryAllByRole("dialog")).toHaveLength(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("still downloads files", () => {
    const { title } = renderDocuments(true);

    expect(
      within(screen.getByRole("table")).getByRole("link", {
        name: documentsText.actions.label(documentsText.actions.download, title),
      }),
    ).toHaveAttribute("href", expect.stringContaining("/files/"));
  });
});

describe("for a user who may write", () => {
  it("changes the status at once, with no explanation", async () => {
    const mockChangeStatus = vi.fn(() => Promise.resolve(null));
    const { user } = renderAs(
      false,
      <StatusTag
        application={{ id: application.id, name, status: application.status }}
        changeStatus={mockChangeStatus}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: applicationsText.statusChange.trigger(
          applicationsText.status[application.status],
          name,
        ),
      }),
    );
    await user.click(within(screen.getByRole("menu")).getAllByRole("menuitem")[0] as HTMLElement);

    expect(mockChangeStatus).toHaveBeenCalledOnce();
    expect(queryExplanation()).not.toBeInTheDocument();
  });

  it("archives and opens the delete confirmation", async () => {
    const { actions, user } = renderRowActions(false);

    await user.click(
      screen.getByRole("button", {
        name: applicationsText.actions.label(applicationsText.actions.archive, name),
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: applicationsText.actions.label(applicationsText.actions.delete, name),
      }),
    );

    expect(actions.archive).toHaveBeenCalledWith(application.id);
    expect(
      screen.getByRole("alertdialog", { name: applicationsText.deleteDialog.title }),
    ).toBeVisible();
    expect(queryExplanation()).not.toBeInTheDocument();
  });

  it("saves the form", async () => {
    const { save, user } = renderForm(false, false);

    await user.type(
      screen.getByRole("textbox", { name: applicationsText.form.labels.companyName }),
      "Acme",
    );
    await user.type(
      screen.getByRole("textbox", { name: applicationsText.form.labels.positionTitle }),
      "Lead",
    );
    await user.click(screen.getByRole("button", { name: applicationsText.form.submit }));

    expect(save).toHaveBeenCalledOnce();
    expect(queryExplanation()).not.toBeInTheDocument();
  });

  it("opens the upload dialog on the documents page", async () => {
    const { user } = renderDocuments(false);

    await user.click(screen.getByRole("button", { name: documentsText.upload }));

    expect(screen.getByRole("dialog", { name: documentsText.uploadDialog.title })).toBeVisible();
    expect(queryExplanation()).not.toBeInTheDocument();
  });
});
