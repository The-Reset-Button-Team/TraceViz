/**
 * Cinema feature flags. The SVG Workbench must keep working when the optional
 * render service is absent (docs/CINEMA.md, docs/ARCHITECTURE.md).
 */

function env(): Readonly<Record<string, string | undefined>> {
  // Must stay the literal `import.meta.env` so Vite substitutes the flag in
  // dev as well as in the production build.
  return import.meta.env ?? {};
}

export type CinemaConfig = {
  readonly enabled: boolean;
  readonly renderUrl: string;
};

export function cinemaConfig(): CinemaConfig {
  const value = env();
  return {
    // Cinema is on by default; only an explicit "false" turns it off so the
    // SVG workbench keeps working when the optional service is absent.
    enabled: value["VITE_CINEMA_ENABLED"] !== "false",
    renderUrl: value["VITE_RENDER_URL"] ?? "http://localhost:8000",
  };
}
