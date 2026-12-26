import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildApplication } from "@/test/application.fixture";
import { messages } from "@/ui/messages";
import { ApplicationForm } from "./ApplicationForm";

const { mockMarkdown } = vi.hoisted(() => ({ mockMarkdown: vi.fn(() => null) }));
vi.mock("react-markdown", () => ({ default: mockMarkdown }));

const t = messages.applications.form;

function renderForm() {
  render(
    <ApplicationForm
      application={buildApplication({ jobDescription: "## The role" })}
      update={vi.fn()}
      backHref="/list"
      citySearch={{ action: "/api/cities", name: "q" }}
      sourceSearch={{ action: "/api/sources", name: "q" }}
      documents={[]}
      uploadDocument={vi.fn()}
    />,
  );
  return { user: userEvent.setup() };
}

describe("rendering a job description, slow for a long one", () => {
  beforeEach(() => {
    mockMarkdown.mockClear();
  });

  it("waits until the panel is opened", async () => {
    const { user } = renderForm();
    expect(mockMarkdown).not.toHaveBeenCalled();

    await user.click(screen.getByText(t.jobDescription.title));

    await vi.waitFor(() => expect(mockMarkdown).toHaveBeenCalled());
  });

  it("is not repeated by typing a salary or a contact beside an open panel", async () => {
    const { user } = renderForm();
    for (const { title } of [t.jobDescription, t.salary, t.contact]) {
      await user.click(screen.getByText(title));
    }
    const salary = screen.getByRole("textbox", { name: t.salary.amounts.asked.from });
    const contactName = screen.getByRole("textbox", { name: t.contact.labels.name });
    await vi.waitFor(() => expect(mockMarkdown).toHaveBeenCalled());
    mockMarkdown.mockClear();

    await user.type(salary, "60000");
    await user.type(contactName, "Jane Doe");

    expect(mockMarkdown).not.toHaveBeenCalled();
  });
});
