import type { DocumentType } from "@/domain/document/model";
import { cn } from "@/lib/utils";
import { messages } from "@/ui/messages";
import styles from "./TypeTag.module.css";

export type TypeTagProps = {
  type: DocumentType;
  isCompact?: boolean;
};

/** A document's type, in the shape of the status tag; static, not a control. */
export function TypeTag({ type, isCompact = false }: TypeTagProps) {
  return (
    <span data-type={type} className={cn(styles.tag, isCompact && styles.compact)}>
      {messages.documents.type[type]}
    </span>
  );
}
