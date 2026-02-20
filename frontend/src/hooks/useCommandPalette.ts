import { useState, useEffect, useCallback } from "react";

export interface Command {
  id: string;
  label: string;
  shortcut?: string;
  action: () => void;
}

export function useCommandPalette(commands: Command[], onOpen?: () => void) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");

  const open = useCallback(() => {
    setSearch("");
    setIsOpen(true);
    onOpen?.();
  }, [onOpen]);

  const close = useCallback(() => {
    setIsOpen(false);
    setSearch("");
  }, []);

  const toggle = useCallback(() => {
    if (isOpen) close();
    else open();
  }, [isOpen, open, close]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "Escape" && isOpen) {
        close();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, toggle, close]);

  const filtered = search
    ? commands.filter((cmd) =>
        cmd.label.toLowerCase().includes(search.toLowerCase()),
      )
    : commands;

  return {
    isOpen,
    open,
    close,
    search,
    setSearch,
    filtered,
  };
}
