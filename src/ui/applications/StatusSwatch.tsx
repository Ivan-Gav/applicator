import type { ApplicationStatus } from "@/domain/application/model";
import styles from "./StatusTag.module.css";

/** The colour square of a status. Decorative: the status is always named beside it. */
export type StatusSwatchProps = {
  status: ApplicationStatus;
};

export function StatusSwatch({ status }: StatusSwatchProps) {
  return <span aria-hidden data-status={status} className={styles.swatch} />;
}
