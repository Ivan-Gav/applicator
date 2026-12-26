import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { messages } from "@/ui/messages";
import { JobDescriptionMarkdown } from "./JobDescriptionMarkdown";

const t = messages.applications.form.jobDescription;

function renderMarkdown(text: string) {
  render(<JobDescriptionMarkdown text={text} />);
}

describe("JobDescriptionMarkdown", () => {
  it("shows raw HTML as the text it is, creating none of its elements", () => {
    renderMarkdown(
      '<script>alert(1)</script>\n\n<img src="https://tracker.example/pixel.gif" onerror="alert(2)">\n\n<a href="https://example.com">here</a>',
    );

    expect(document.body).toHaveTextContent("<script>alert(1)</script>");
    expect(document.body).toHaveTextContent('onerror="alert(2)"');
    expect(document.body).toHaveTextContent('<a href="https://example.com">here</a>');
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("keeps a link's text and drops the link, whatever its address", () => {
    renderMarkdown(
      [
        "[Apply now](javascript:alert(1))",
        "[Mixed case](JaVaScRiPt:alert(1))",
        "[Data](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)",
        "[Careers](https://example.com/careers)",
        "<https://example.com/autolink>",
        "https://example.com/bare",
      ].join("\n\n"),
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    for (const text of ["Apply now", "Mixed case", "Data", "Careers"]) {
      expect(screen.getByText(text)).toBeVisible();
    }
    expect(screen.getByText("https://example.com/bare")).toBeVisible();
  });

  it("loads no image, not even by its markdown", () => {
    renderMarkdown("Before ![Team photo](https://tracker.example/photo.png) after");

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("paragraph")).toHaveTextContent(/^Before after$/);
  });

  it("renders headings below the page's own", () => {
    renderMarkdown("# One\n\n## Two\n\n### Three\n\n#### Four\n\n###### Six");

    expect(screen.getByRole("heading", { level: 3, name: "One" })).toBeVisible();
    expect(screen.getByRole("heading", { level: 3, name: "Two" })).toBeVisible();
    expect(screen.getByRole("heading", { level: 4, name: "Three" })).toBeVisible();
    expect(screen.getByRole("heading", { level: 5, name: "Four" })).toBeVisible();
    expect(screen.getByRole("heading", { level: 5, name: "Six" })).toBeVisible();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("keeps a single line break inside a paragraph", () => {
    renderMarkdown("First line\nSecond line");

    expect(screen.getByRole("paragraph")).toContainHTML("First line<br>");
  });

  it("renders lists, tables, quotes and code", () => {
    renderMarkdown(
      [
        "- **Go** and ~~Java~~\n  - nested *item*",
        "1. first\n2. second",
        "| Stack | Years |\n| --- | --- |\n| Go | 5 |",
        "> Quoted",
        "`inline` and\n\n```\nblock\n```",
        "---",
      ].join("\n\n"),
    );

    expect(screen.getAllByRole("list")).toHaveLength(3);
    expect(screen.getByRole("table")).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "Stack" })).toBeVisible();
    expect(screen.getByRole("strong")).toHaveTextContent("Go");
    expect(screen.getByRole("deletion")).toHaveTextContent("Java");
    expect(screen.getByRole("emphasis")).toHaveTextContent("item");
    expect(screen.getByRole("blockquote")).toHaveTextContent("Quoted");
    expect(screen.getAllByRole("code").map((code) => code.textContent)).toEqual([
      "inline",
      "block\n",
    ]);
    expect(screen.getByRole("separator")).toBeInTheDocument();
  });

  it("keeps the tildes of ranges, and strikes out only between double ones", () => {
    const { container } = render(
      <JobDescriptionMarkdown text="Base 60~70k EUR, total 80~90k EUR, ~~relocation~~" />,
    );

    expect(container).toHaveTextContent("Base 60~70k EUR, total 80~90k EUR, relocation");
    expect(screen.getAllByRole("deletion").map((element) => element.textContent)).toEqual([
      "relocation",
    ]);
  });

  it("shows a task list's boxes, which cannot be changed", () => {
    renderMarkdown("- [x] Shipped\n- [ ] Planned");

    expect(screen.getByRole("checkbox", { name: t.task(true) })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: t.task(false) })).not.toBeChecked();
    for (const checkbox of screen.getAllByRole("checkbox")) {
      expect(checkbox).toBeDisabled();
    }
  });
});
