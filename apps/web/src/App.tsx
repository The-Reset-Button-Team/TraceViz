import { useEffect } from "react";
import { AuthPanel } from "./components/AuthPanel";
import { ClassPanel } from "./components/ClassPanel";
import { EventRail } from "./components/EventRail";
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
import { useAuthStore } from "./store/useAuthStore";
import { useLabStore } from "./store/useLabStore";

export function App(): JSX.Element {
  const init = useLabStore((state) => state.init);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const view = useAuthStore((state) => state.view);

  useEffect(() => {
    init();
    void bootstrap();
  }, [init, bootstrap]);

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar />

      {view === "auth" ? (
        <AuthPanel />
      ) : view === "classes" ? (
        <ClassPanel />
      ) : view === "study" ? (
        <StudyPanel />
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
              <PseudocodePanel />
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
              <StateInspector />
              <WhyPanel />
              <HintPanel />
            </aside>
          </main>

          <EventRail />
          <Timeline />
        </>
      )}
    </div>
  );
}
