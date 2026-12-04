import { LONG_WAIT_DAYS } from "@/domain/application/list";
import { cn } from "@/lib/utils";
import { StatusLabel } from "@/ui/applications/StatusLabel";
import { StatusSwatch } from "@/ui/applications/StatusSwatch";
import {
  FILTER_CHIP_CLASS,
  FILTER_CHIP_COUNT_OFF_CLASS,
  FILTER_CHIP_COUNT_ON_CLASS,
  FILTER_CHIP_OFF_CLASS,
  FILTER_CHIP_ON_CLASS,
} from "@/ui/filter-chip";
import { SearchIcon } from "@/ui/icons/SearchIcon";
import { messages } from "@/ui/messages";
import { Illustration } from "./Illustration";
import { CARD_CLASS } from "./illustration-classes";
import { type SampleRow, sampleChips, sampleRows, sampleSearch } from "./samples";

const t = messages.home.visuals;
const applicationsText = messages.applications;

const BACK_LAYER_CLASS = "opacity-40 blur-[1.2px] saturate-50";
// Narrow: no day applied, which leaves room for the company.
const ROW_GRID_CLASS =
  "grid grid-cols-[76px_minmax(0,1fr)_108px_46px] items-center gap-x-3 border-t px-4 py-2.25 text-[13px] max-medium:grid-cols-[minmax(0,1fr)_auto_36px] max-medium:gap-x-2 max-medium:px-3";
// A picture's chips keep the wide size: touch sizes are for controls.
const PICTURE_CHIP_CLASS = "max-wide:h-7.5 max-wide:px-2.75";

type ListRowProps = {
  row: SampleRow;
};

function ListRow({ row }: ListRowProps) {
  const { applied, company, city, status, waiting } = row;

  return (
    <div className={ROW_GRID_CLASS}>
      <span className="font-mono text-xs max-medium:hidden">{applied}</span>
      <span className="flex min-w-0 flex-col gap-px">
        <span className="truncate font-semibold">{company}</span>
        <span className="text-xs text-muted-foreground">{city}</span>
      </span>
      <StatusLabel status={status} />
      <span
        className={cn(
          "text-right font-mono text-xs",
          waiting !== null && waiting >= LONG_WAIT_DAYS ? "font-semibold" : "text-muted-foreground",
        )}
      >
        {waiting === null ? applicationsText.waiting.none : applicationsText.waiting.days(waiting)}
      </span>
    </div>
  );
}

/** 01: the whole list behind, and in front the search for a city with the filter chips. */
export function ListIllustration() {
  const matchingRows = sampleRows
    .filter((row) => row.city === sampleSearch.city)
    .slice(0, sampleSearch.shownRows);

  return (
    <Illustration narrowClassName="max-medium:h-82.5">
      <div
        className={cn(
          CARD_CLASS,
          BACK_LAYER_CLASS,
          "top-0 right-17.5 left-0 h-100 overflow-hidden max-medium:right-9 max-medium:h-full",
        )}
      >
        <div className={cn(ROW_GRID_CLASS, "border-t-0 pt-3 text-xs text-muted-foreground")}>
          <span className="font-semibold text-foreground max-medium:hidden">
            {applicationsText.columns.appliedAt} {messages.list.sortIndicator.desc}
          </span>
          <span>{applicationsText.columns.company}</span>
          <span>{applicationsText.columns.status}</span>
          <span className="text-right">{applicationsText.columns.waiting}</span>
        </div>
        {sampleRows.map((row) => (
          <ListRow key={row.company} row={row} />
        ))}
      </div>

      <div
        className={cn(
          CARD_CLASS,
          "top-32.5 right-0 left-17.5 overflow-hidden max-medium:top-24 max-medium:left-7",
        )}
      >
        <div className="flex h-11 items-center gap-2.5 border-b px-3.5">
          <SearchIcon className="size-3.75 shrink-0 text-muted-foreground" />
          <span className="text-[15px]">{sampleSearch.text}</span>
          <span className="h-4.5 w-0.5 bg-foreground" />
          <span className="ml-auto font-mono text-xs text-muted-foreground">
            {t.count(sampleSearch.matching, sampleSearch.total)}
          </span>
        </div>
        <div className="flex flex-wrap gap-2 border-b px-3.5 py-2.5">
          {sampleChips.map(({ status, count, isOn, isShownNarrow }) => (
            <span
              key={status ?? "waiting"}
              className={cn(
                FILTER_CHIP_CLASS,
                PICTURE_CHIP_CLASS,
                isOn ? FILTER_CHIP_ON_CLASS : FILTER_CHIP_OFF_CLASS,
                !isShownNarrow && "max-medium:hidden",
              )}
            >
              {status !== null && <StatusSwatch status={status} />}
              {status === null
                ? applicationsText.filters.waitingLong(LONG_WAIT_DAYS)
                : applicationsText.status[status]}
              <span
                className={cn(
                  "font-mono text-xs",
                  isOn ? FILTER_CHIP_COUNT_ON_CLASS : FILTER_CHIP_COUNT_OFF_CLASS,
                )}
              >
                {count}
              </span>
            </span>
          ))}
        </div>
        {matchingRows.map((row, index) => (
          <div
            key={row.company}
            className={cn(index >= sampleSearch.shownRowsNarrow && "max-medium:hidden")}
          >
            <ListRow row={row} />
          </div>
        ))}
      </div>
    </Illustration>
  );
}
