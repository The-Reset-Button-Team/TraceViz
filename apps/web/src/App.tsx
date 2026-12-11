import { Suspense, lazy, useEffect, useState } from "react";
import { AuthPanel } from "./components/AuthPanel";
import { ClassPanel } from "./components/ClassPanel";
import { EventRail } from "./components/EventRail";
import { GuidedTour } from "./components/GuidedTour";
import { HintPanel } from "./components/HintPanel";
import { InputPanel } from "./components/InputPanel";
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
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const view = useAuthStore((state) => state.view);
  const studyEnabled = useStudyStore((state) => state.enabled);
  const studyConsented = useStudyStore((state) => state.consented);
  const [showHome, setShowHome] = useState(false);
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
    <div className="flex min-h-screen flex-col">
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
        <AuthPanel />
      ) : view === "classes" ? (
        <ClassPanel />
      ) : view === "study" ? (
        <StudyPanel />
      ) : showHome ? (
        <Suspense
          fallback={
            <div className="mx-auto w-full max-w-5xl p-8 text-xs text-muted">
              Loading overview…
            </div>
          }
        >
          <HomeView onEnterLab={() => setShowHome(false)} />
        </Suspense>
      ) : (
        <>
          <InputPanel />

          <div className="border-y border-line">
            <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-end gap-2 px-4 py-2">
              <PlaybackControls />
            </div>
          </div>

          <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_320px]">
            <aside className="border-b border-line lg:border-b-0 lg:border-r">
              <div className="flex items-center justify-between border-b border-line px-4 py-2 lg:hidden">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Pseudocode
                </span>
                <button
                  type="button"
                  aria-expanded={mobilePseudocodeOpen}
                  onClick={() => setMobilePseudocodeOpen((o) => !o)}
                  className="rounded-[var(--radius-control)] border border-line px-2 py-0.5 text-xs text-ink"
                >
                  {mobilePseudocodeOpen ? "Collapse" : "Expand"}
                </button>
              </div>
              <div className={mobilePseudocodeOpen ? "block" : "hidden lg:block"}>
                <PseudocodePanel />
              </div>
            </aside>

            <section className="flex min-h-[460px] flex-col">
              <div className="flex-1 p-4">
                <TraceCanvas />
              </div>
              <div className="border-t border-line p-4">
                <ModePanel />
              </div>
            </section>

            <aside className="border-t border-line lg:border-t-0 lg:border-l">
              <div className="flex items-center justify-between border-b border-line px-4 py-2 lg:hidden">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Inspector &amp; Hints
                </span>
                <button
                  type="button"
                  aria-expanded={mobileInspectorOpen}
                  onClick={() => setMobileInspectorOpen((o) => !o)}
                  className="rounded-[var(--radius-control)] border border-line px-2 py-0.5 text-xs text-ink"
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
          <GuidedTour />
        </>
      )}
    </div>
  );
}
