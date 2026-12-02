"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import type { DocumentRowData, DocumentRowVersion } from "./document-row-data";

type ChosenVersions = {
  versionIdByChoice: Readonly<Record<string, string>>;
  choose: (choice: string, versionId: string) => void;
};

const ChosenVersionsContext = createContext<ChosenVersions | null>(null);

export type ChosenVersionsProviderProps = {
  children: ReactNode;
};

/** Holds the version picked for each document, shared by its table row and its card. */
export function ChosenVersionsProvider({ children }: ChosenVersionsProviderProps) {
  const [versionIdByChoice, setVersionIdByChoice] = useState<Readonly<Record<string, string>>>({});

  function choose(choice: string, versionId: string) {
    setVersionIdByChoice((current) => ({ ...current, [choice]: versionId }));
  }

  return (
    <ChosenVersionsContext value={{ versionIdByChoice, choose }}>{children}</ChosenVersionsContext>
  );
}

export type ChosenVersion = {
  /** Undefined only for a document without versions, which is never shown. */
  chosenVersion: DocumentRowVersion | undefined;
  choose: (versionId: string) => void;
};

/** The version a document shows and opens: the newest, until another is picked. */
export function useChosenVersion({
  id,
  versions,
}: Pick<DocumentRowData, "id" | "versions">): ChosenVersion {
  const chosenVersions = useContext(ChosenVersionsContext);
  if (chosenVersions === null) {
    throw new Error("useChosenVersion needs a ChosenVersionsProvider above it.");
  }
  const [newestVersion] = versions;
  // Changes with a new version, which then starts out chosen.
  const choice = `${id}:${newestVersion?.id}`;
  const chosenId = chosenVersions.versionIdByChoice[choice];
  return {
    chosenVersion: versions.find((version) => version.id === chosenId) ?? newestVersion,
    choose: (versionId) => chosenVersions.choose(choice, versionId),
  };
}
