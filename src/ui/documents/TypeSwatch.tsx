import type { DocumentType } from "@/domain/document/model";
import styles from "./TypeTag.module.css";

export type TypeSwatchProps = {
  type: DocumentType;
};

/** A colour square standing for a type, as in its filter chip; decorative. */
export function TypeSwatch({ type }: TypeSwatchProps) {
  return <span aria-hidden data-type={type} className={styles.swatch} />;
}
