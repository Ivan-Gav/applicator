import type { ApplicationStatus } from "@/domain/application/model";
import { messages } from "@/ui/messages";
import styles from "./StatusTag.module.css";

/** A status in the shape of its tag; static, not a control. */
export function StatusLabel({ status }: { status: ApplicationStatus }) {
  return (
    <span data-status={status} className={styles.tag}>
      {messages.applications.status[status]}
    </span>
  );
}
