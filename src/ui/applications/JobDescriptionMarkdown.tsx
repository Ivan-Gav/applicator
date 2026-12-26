import { memo, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { messages } from "@/ui/messages";
import styles from "./job-description.module.css";

const t = messages.applications.form.jobDescription;

// Everything else is replaced by its content: a link by its text, an image
// (which has none) by nothing. Raw HTML is never parsed into elements; without
// rehype-raw, react-markdown turns it into text.
const ALLOWED_ELEMENTS = [
  "p",
  "br",
  "strong",
  "em",
  "del",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "input",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "blockquote",
  "hr",
  "code",
  "pre",
];

type ChildrenProps = { children?: ReactNode };

// Headings start below the page's own: `#` and `##` are h3, `###` is h4, the rest h5.
function MajorHeading({ children }: ChildrenProps) {
  return <h3>{children}</h3>;
}

function MinorHeading({ children }: ChildrenProps) {
  return <h4>{children}</h4>;
}

function SmallHeading({ children }: ChildrenProps) {
  return <h5>{children}</h5>;
}

function ScrollingTable({ children }: ChildrenProps) {
  return (
    <div className={styles.tableScroll}>
      <table>{children}</table>
    </div>
  );
}

// remark-gfm makes the only input: a task list item's checkbox.
function TaskCheckbox({ checked: isChecked }: { checked?: boolean }) {
  const isDone = isChecked === true;
  return <input type="checkbox" checked={isDone} disabled readOnly aria-label={t.task(isDone)} />;
}

const components: Components = {
  h1: MajorHeading,
  h2: MajorHeading,
  h3: MinorHeading,
  h4: SmallHeading,
  h5: SmallHeading,
  h6: SmallHeading,
  table: ScrollingTable,
  input: TaskCheckbox,
};

export type JobDescriptionMarkdownProps = {
  /** Markdown from anywhere; nothing in it is trusted. */
  text: string;
};

/**
 * A job description as formatted text: no links, no images, no HTML.
 * Memoised: parsing 50,000 characters takes about 200 ms.
 */
export const JobDescriptionMarkdown = memo(function JobDescriptionMarkdown({
  text,
}: JobDescriptionMarkdownProps) {
  return (
    <div className={styles.markdown}>
      <Markdown
        // A single tilde is a range (60~70k), not strikethrough.
        remarkPlugins={[[remarkGfm, { singleTilde: false }], remarkBreaks]}
        allowedElements={ALLOWED_ELEMENTS}
        unwrapDisallowed
        components={components}
      >
        {text}
      </Markdown>
    </div>
  );
});
