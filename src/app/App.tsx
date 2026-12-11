import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Welcome } from "./Welcome";
import { Workbench } from "./Workbench";
import { applyTheme, initialTheme, type Theme } from "./theme";

type Entry = {
  readonly packId: string;
  readonly programId: string;
  readonly note: string;
  readonly key: number;
};

export function App(): ReactElement {
  const [theme, setTheme] = useState<Theme>(() => initialTheme());
  const [entry, setEntry] = useState<Entry | null>(null);
  const sequence = useRef(0);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function toggleTheme(): void {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }

  function open(packId: string, programId: string, note: string): void {
    sequence.current += 1;
    setEntry({ packId, programId, note, key: sequence.current });
  }

  return (
    <Tooltip.Provider delayDuration={300} skipDelayDuration={120}>
      <div className="ambient" aria-hidden />
      {entry === null ? (
        <Welcome theme={theme} onToggleTheme={toggleTheme} onOpen={open} />
      ) : (
        <Workbench
          key={entry.key}
          initialPackId={entry.packId}
          initialProgramId={entry.programId}
          initialNote={entry.note}
          theme={theme}
          onToggleTheme={toggleTheme}
          onBack={() => setEntry(null)}
        />
      )}
    </Tooltip.Provider>
  );
}
