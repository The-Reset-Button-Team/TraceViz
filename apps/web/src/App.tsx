import { Suspense, lazy, useEffect, useState } from "react";
import { AuthPanel } from "./components/AuthPanel";
import { ClassPanel } from "./components/ClassPanel";
import { EventRail } from "./components/EventRail";
import { GuidedTour } from "./components/GuidedTour";
import { HintPanel } from "./components/HintPanel";
import { InputPanelDrawer, InputToggleButton } from "./components/InputPanel";
import { ModePanel } from "./components/ModePanel";
import { PlaybackControls } from "./components/PlaybackControls";
import { PseudocodePanel } from "./components/PseudocodePanel";
import { StateInspector } from "./components/StateInspector";
import { StudyPanel } from "./components/StudyPanel";
import { Timeline } from "./components/Timeline";
import { TopBar } from "./components/TopBar";
import { TraceCanvas } from "./components/TraceCanvas";
import { WhyPanel } from "./components/WhyPanel";
import { StickyBanner } from "./components/ui/sticky-banner";
import { useAuthStore } from "./store/useAuthStore";
import { useLabStore } from "./store/useLabStore";
import { useStudyStore } from "./store/useStudyStore";

const HomeView = lazy(() => import("./components/HomeView"));

export function App(): JSX.Element {
  const init = useLabStore((state) => state.init);
  const mode = useLabStore((state) => state.mode);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const view = useAuthStore((state) => state.view);
  const studyEnabled = useStudyStore((state) => state.enabled);
  const studyConsented = useStudyStore((state) => state.consented);
  const [showHome, setShowHome] = useState(false);
  const [inputOpen, setInputOpen] = useState(false);
  const [mobilePseudocodeOpen, setMobilePseudocodeOpen] = useState(true);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(true);

  useEffect(() => {
    init();
    void bootstrap();
  }, [init, bootstrap]);

  useEffect(() => {
    if (view !== "lab") {
      setShowHome(false);
    }
  }, [view]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--surface-0)] text-ink lg:h-dvh lg:overflow-hidden">
      {studyEnabled && studyConsented ? (
        <StickyBanner>
          Study mode is on — practice events are logged pseudonymously.
        </StickyBanner>
      ) : null}

      <TopBar
        showHome={showHome}
        onOpenHome={() => setShowHome((prev) => !prev)}
        onCloseHome={() => setShowHome(false)}
      />

      {view === "auth" ? (
        <div className="flex-1 overflow-y-auto">
          <AuthPanel />
        </div>
      ) : view === "classes" ? (
        <div className="flex-1 overflow-y-auto">
          <ClassPanel />
        </div>
      ) : view === "study" ? (
        <div className="flex-1 overflow-y-auto">
          <StudyPanel />
        </div>
      ) : showHome ? (
        <div className="flex-1 overflow-y-auto">
          <Suspense
            fallback={
              <div className="mx-auto w-full max-w-5xl p-8 text-xs text-muted">
                Loading overview…
              </div>
            }
          >
            <HomeView onEnterLab={() => setShowHome(false)} />
          </Suspense>
        </div>
      ) : (
        <>
          {/* Merged compact controls strip */}
          <div className="shrink-0 border-b border-line bg-[var(--surface-1)]">
            <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-2 px-4 py-2">
              <div className="flex items-center gap-2">
                <InputToggleButton
                  open={inputOpen}
                  onToggle={() => setInputOpen((o) => !o)}
                />
                <GuidedTour />
              </div>
              <PlaybackControls />
            </div>
          </div>

          <InputPanelDrawer open={inputOpen} />

          <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[310px_minmax(0,1fr)_340px]">
            <aside className="border-b border-line lg:min-h-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
              <div className="flex items-center justify-between border-b border-line px-4 py-2 lg:hidden">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Pseudocode
                </span>
                <button
                  type="button"
                  aria-expanded={mobilePseudocodeOpen}
                  onClick={() => setMobilePseudocodeOpen((o) => !o)}
                  className="min-h-[32px] rounded-[var(--radius-control)] border border-line bg-[var(--surface-1)] px-2.5 py-1 text-xs text-ink"
                >
                  {mobilePseudocodeOpen ? "Collapse" : "Expand"}
                </button>
              </div>
              <div
                className={
                  mobilePseudocodeOpen ? "block lg:h-full" : "hidden lg:block lg:h-full"
                }
              >
                <PseudocodePanel />
              </div>
            </aside>

            <section className="flex min-h-[300px] flex-col lg:min-h-0 lg:overflow-y-auto">
              <div className="flex flex-1 flex-col p-4">
                <TraceCanvas />
              </div>
              {mode !== "watch" ? (
                <div className="shrink-0 border-t border-line bg-[var(--surface-1)] p-4">
                  <ModePanel />
                </div>
              ) : null}
            </section>

            <aside className="border-t border-line lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l">
              <div className="flex items-center justify-between border-b border-line px-4 py-2 lg:hidden">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Inspector &amp; Hints
                </span>
                <button
                  type="button"
                  aria-expanded={mobileInspectorOpen}
                  onClick={() => setMobileInspectorOpen((o) => !o)}
                  className="min-h-[32px] rounded-[var(--radius-control)] border border-line bg-[var(--surface-1)] px-2.5 py-1 text-xs text-ink"
                >
                  {mobileInspectorOpen ? "Collapse" : "Expand"}
                </button>
              </div>
              <div className={mobileInspectorOpen ? "block" : "hidden lg:block"}>
                <StateInspector />
                <WhyPanel />
                <HintPanel />
              </div>
            </aside>
          </main>

          <EventRail />
          <Timeline />
        </>
      )}
    </div>
  );
}
