import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  type ApplicationStatus,
  applicationStatuses,
  StatusChangeFailure,
} from "@/domain/application/model";
import { getLikelyNextStatuses, getOtherNextStatuses } from "@/domain/application/rules";
import type { StatusChange } from "@/domain/application/schema";
import { buildApplication } from "@/test/application.fixture";
import { messages } from "@/ui/messages";
import { StatusTag, type StatusTagProps } from "./StatusTag";

const t = messages.applications;
const statusChangeText = t.statusChange;
const name = t.name({ companyName: "Acme", positionTitle: "Engineer" });

function buildTagApplication(status: ApplicationStatus) {
  return { id: buildApplication().id, name, status };
}

function renderTag(application: StatusTagProps["application"]) {
  const mockChangeStatus = vi.fn<
    (id: string, change: StatusChange) => Promise<StatusChangeFailure | null>
  >(() => Promise.resolve(null));
  render(<StatusTag application={application} changeStatus={mockChangeStatus} />);
  return { changeStatus: mockChangeStatus, user: userEvent.setup() };
}

function getTrigger(status: ApplicationStatus) {
  return screen.getByRole("button", { name: statusChangeText.trigger(t.status[status], name) });
}

async function openMenu(user: ReturnType<typeof userEvent.setup>, status: ApplicationStatus) {
  await user.click(getTrigger(status));
  return screen.getByRole("menu");
}

describe("StatusTag", () => {
  it.each(applicationStatuses)("shows %s as a menu button led by its label", (status) => {
    renderTag(buildTagApplication(status));

    expect(getTrigger(status)).toHaveAttribute("aria-haspopup", "menu");
    expect(getTrigger(status)).toHaveTextContent(t.status[status]);
  });

  it.each(applicationStatuses)(
    "offers from %s the likely moves first, then every other status past a separator",
    async (status) => {
      const { user } = renderTag(buildTagApplication(status));
      const likely = getLikelyNextStatuses(status);

      const menu = await openMenu(user, status);

      expect(within(menu).getByRole("group", { name: statusChangeText.menuTitle })).toBeVisible();
      expect(
        within(menu)
          .getAllByRole("menuitem")
          .map((item) => item.textContent),
      ).toEqual([
        ...likely.map((to) =>
          to === status ? statusChangeText.again(t.status[to]) : t.status[to],
        ),
        ...getOtherNextStatuses(status).map((to) => t.status[to]),
      ]);
      expect(within(menu).queryAllByRole("separator")).toHaveLength(likely.length > 0 ? 1 : 0);
    },
  );

  it("moves a closed application on, as when an offer follows a rejection", async () => {
    const { changeStatus, user } = renderTag(buildTagApplication("rejected"));

    const menu = await openMenu(user, "rejected");
    await user.click(within(menu).getByRole("menuitem", { name: t.status.offer }));

    expect(changeStatus).toHaveBeenCalledExactlyOnceWith("00000000-0000-4000-8000-0000000000a1", {
      status: "offer",
    });
  });

  it("calls a repeated interview another round, not a plain interview", async () => {
    const { user } = renderTag(buildTagApplication("interview"));

    const menu = await openMenu(user, "interview");

    expect(
      within(menu).getByRole("menuitem", { name: statusChangeText.again(t.status.interview) }),
    ).toBeVisible();
    expect(
      within(menu).queryByRole("menuitem", { name: t.status.interview }),
    ).not.toBeInTheDocument();
  });

  it("moves at once to the status picked, sending only the status: the server dates it", async () => {
    const { changeStatus, user } = renderTag(buildTagApplication("applied"));

    const menu = await openMenu(user, "applied");
    await user.click(within(menu).getByRole("menuitem", { name: t.status.screening }));

    expect(changeStatus).toHaveBeenCalledExactlyOnceWith("00000000-0000-4000-8000-0000000000a1", {
      status: "screening",
    });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([StatusChangeFailure.Outdated, StatusChangeFailure.Invalid])(
    "explains a %s refusal",
    async (failure) => {
      const { changeStatus, user } = renderTag(buildTagApplication("applied"));
      changeStatus.mockResolvedValue(failure);

      const menu = await openMenu(user, "applied");
      await user.click(within(menu).getByRole("menuitem", { name: t.status.rejected }));

      expect(await screen.findByRole("alert")).toHaveTextContent(statusChangeText.failure[failure]);
    },
  );

  it("says so when the change fails outright", async () => {
    const { changeStatus, user } = renderTag(buildTagApplication("applied"));
    changeStatus.mockRejectedValue(new Error("network down"));

    const menu = await openMenu(user, "applied");
    await user.click(within(menu).getByRole("menuitem", { name: t.status.rejected }));

    expect(await screen.findByRole("alert")).toHaveTextContent(statusChangeText.failed);
  });

  it("stays disabled until hydration, as a click then would be lost", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <StatusTag application={buildTagApplication("applied")} changeStatus={vi.fn()} />,
    );

    expect(within(container).getByRole("button")).toBeDisabled();
  });
});
