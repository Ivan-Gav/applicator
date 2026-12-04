import { cn } from "@/lib/utils";
import { StatusLabel } from "@/ui/applications/StatusLabel";
import { StatusSwatch } from "@/ui/applications/StatusSwatch";
import { TypeTag } from "@/ui/documents/TypeTag";
import { messages } from "@/ui/messages";
import { Illustration } from "./Illustration";
import { CARD_CLASS, LABEL_CLASS } from "./illustration-classes";
import { sampleApplication, sampleFieldBars } from "./samples";

const t = messages.home.visuals;
const applicationsText = messages.applications;

/** 02: the application page behind, and in front its history, contact and the documents sent. */
export function ApplicationIllustration() {
  const {
    company,
    position,
    status,
    waiting,
    history,
    contact: { name: contactName, role: contactRole, email: contactEmail },
    documents,
  } = sampleApplication;
  const sideCardClass = cn(CARD_CLASS, "right-0 w-70 px-3.5 py-3 max-medium:w-[66%]");

  return (
    <Illustration narrowClassName="max-medium:h-75">
      <div
        className={cn(
          CARD_CLASS,
          "top-0 left-0 flex h-115 w-[64%] flex-col gap-4 overflow-hidden p-5.5 opacity-68 blur-[0.6px] saturate-75 max-medium:h-full max-medium:w-[72%] max-medium:p-4",
        )}
      >
        <div className="flex flex-col gap-2.5">
          <span className="font-display text-2xl leading-none font-semibold">{company}</span>
          <span className="text-sm text-muted-foreground">{position}</span>
          <div className="mt-1 flex items-center gap-4">
            <StatusLabel status={status} />
            <span className="font-mono text-xs text-muted-foreground">{t.waiting(waiting)}</span>
          </div>
        </div>
        <div className="mt-2.5 flex flex-col gap-2.5">
          {sampleFieldBars.map((width, index) => (
            // A fixed picture: the bars never reorder, and widths repeat.
            <span
              key={index}
              className="h-2.5 rounded-xs bg-border"
              style={{ width: `${width}%` }}
            />
          ))}
        </div>
      </div>

      <div className={cn(sideCardClass, "top-5 flex flex-wrap gap-x-3 gap-y-2 max-medium:top-8.5")}>
        <span className={cn(LABEL_CLASS, "w-full")}>{applicationsText.page.history}</span>
        {history.map(({ status: eventStatus, date }, index) => (
          // A status may repeat; the list is fixed.
          <span key={index} className="inline-flex items-center gap-1.5 text-xs">
            <StatusSwatch status={eventStatus} />
            <span className="font-semibold">{applicationsText.status[eventStatus]}</span>
            <span className="font-mono text-muted-foreground">{date}</span>
          </span>
        ))}
      </div>

      <div className={cn(sideCardClass, "top-37.5 flex flex-col gap-0.75 max-medium:hidden")}>
        <span className={LABEL_CLASS}>{applicationsText.form.contact.title}</span>
        <span className="text-sm font-semibold">{contactName}</span>
        <span className="text-xs text-muted-foreground">{contactRole}</span>
        <span className="font-mono text-[11px]">{contactEmail}</span>
      </div>

      <div className={cn(sideCardClass, "top-67.5 flex flex-col gap-2 max-medium:top-42.5")}>
        <span className={LABEL_CLASS}>{t.documentsSent}</span>
        {documents.map(({ title, version, type }) => (
          <span
            key={title}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 text-xs"
          >
            <span className="flex min-w-0 flex-col gap-0.75">
              <span className="truncate font-semibold">{title}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {version ?? t.singleFile}
              </span>
            </span>
            <TypeTag type={type} isCompact />
          </span>
        ))}
      </div>
    </Illustration>
  );
}
