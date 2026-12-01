/**
 * Cinema feature flags. The SVG Workbench must keep working when the optional
 * render service is absent (docs/CINEMA.md, docs/ARCHITECTURE.md).
 */

type ViteEnv = { readonly env?: Readonly<Record<string, string | undefined>> };

function env(): Readonly<Record<string, string | undefined>> {
  const meta = import.meta as ImportMeta & ViteEnv;
  return meta.env ?? {};
}

export type CinemaConfig = {
  readonly enabled: boolean;
  readonly renderUrl: string;
};

export function cinemaConfig(): CinemaConfig {
  const value = env();
  return {
    enabled: value["VITE_CINEMA_ENABLED"] === "true",
    renderUrl: value["VITE_RENDER_URL"] ?? "http://localhost:8000",
  };
}
