"use client";

import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";
import { useId, useState } from "react";
import { useMenuContainer } from "@/ui/hooks/use-menu-container";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuTrigger,
} from "@/ui/kit/dropdown-menu";
import { MenuShield } from "@/ui/MenuShield";
import { messages } from "@/ui/messages";
import type { AttachableVersion } from "./attachable-documents";

const t = messages.applications.form.documents;

export type VersionMenuProps = {
  title: string;
  /** Newest first. */
  versions: readonly AttachableVersion[];
  sentId: string;
  onPick: (versionId: string) => void;
};

/** The version sent, as a quiet button opening a menu of every version, newest first. */
export function VersionMenu({ title, versions, sentId, onPick }: VersionMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuTitleId = useId();
  const { menuContainer, triggerRef } = useMenuContainer();
  const sentVersion = versions.find((version) => version.id === sentId);

  // The shield closes the menu on its click; closing on pointerdown would
  // remove it before the click, which would land on the page behind.
  function handlePointerDownOutside(event: Event) {
    event.preventDefault();
  }

  function handleShieldClose() {
    setIsOpen(false);
  }

  return (
    <>
      {/* Not modal, as the status menu: the shield below blocks the page instead. */}
      <DropdownMenu modal={false} open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <button
            ref={triggerRef}
            type="button"
            aria-label={t.version(title)}
            className="-ml-1.25 inline-flex max-w-42.5 items-center gap-1.25 rounded-[3px] px-1.25 py-0.75 font-mono text-[13px] text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-wide:min-h-11 max-medium:max-w-full"
          >
            <span className="truncate">{sentVersion?.name}</span>
            <svg
              aria-hidden
              focusable="false"
              width="8"
              height="8"
              viewBox="0 0 8 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="shrink-0"
            >
              <path d="M1 2.5l3 3 3-3" />
            </svg>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          container={menuContainer}
          onPointerDownOutside={handlePointerDownOutside}
          className="w-auto min-w-65 max-medium:w-[min(260px,calc(100vw-24px))] max-medium:min-w-0"
        >
          <DropdownMenuRadioGroup
            aria-labelledby={menuTitleId}
            value={sentId}
            onValueChange={onPick}
          >
            <DropdownMenuLabel id={menuTitleId}>{t.versionMenuTitle}</DropdownMenuLabel>
            {versions.map(({ id, name, uploadedOn }) => (
              <DropdownMenuPrimitive.RadioItem
                key={id}
                value={id}
                className="flex h-8.5 cursor-default items-center max-wide:h-11 justify-between gap-2.5 rounded-md px-2.5 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:ring-2 focus:ring-ring focus:ring-inset"
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <span aria-hidden className="w-3 shrink-0">
                    <DropdownMenuPrimitive.ItemIndicator>✓</DropdownMenuPrimitive.ItemIndicator>
                  </span>
                  <span className="truncate font-mono">{name}</span>
                </span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  {uploadedOn}
                </span>
              </DropdownMenuPrimitive.RadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <MenuShield isOpen={isOpen} container={menuContainer} onClose={handleShieldClose} />
    </>
  );
}
