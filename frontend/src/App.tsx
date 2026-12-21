import "./workflow-motion.css";
import { useScreenSlide } from "./hooks/useScreenSlide";
import { Feedback } from "./components/Feedback";
import React, { useState, useCallback, useEffect } from "react";
import { Atmosphere } from "./components/screens/Atmosphere";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { useReducedMotion } from "./hooks/useReducedMotion";
import { Navbar, type ScreenId } from "./components/Navbar";
import { StartScreen } from "./components/screens/StartScreen";
import { UploadScreen, warmReferenceStudies } from "./components/screens/UploadScreen";
import { ProcessingScreen } from "./components/screens/ProcessingScreen";
const loadDashboard = () => import("./components/screens/DashboardScreen");
const DashboardScreen = React.lazy(()=>loadDashboard().then(m=>({default:m.DashboardScreen})));
const ValidationModal = React.lazy(()=>import("./components/modals/ValidationModal").then(m=>({default:m.ValidationModal})));
import { PipelineModal } from "./components/modals/PipelineModal";
import { AboutModal } from "./components/modals/AboutModal";
import { CommandPalette } from "./components/modals/CommandPalette";
import { IntroOverlay } from "./components/IntroOverlay";
import { useGestureNavigation } from "./hooks/useGestureNavigation";
import {
  CLINICAL_PRESETS,
  checkBackendHealth,
  type BackendHealthStatus,
  type ClinicalPresetId,
  type StoredStudySummary,
  type StudyResult,
} from "./lib/api";

const HISTORY_STORAGE_KEY = "echonet_study_history_v1";

function loadInitialHistory(): StoredStudySummary[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const App: React.FC = () => {
  const [introActive, setIntroActive] = useState<boolean>(true);
  const [introReplayKey, setIntroReplayKey] = useState<number>(0);
  const [forceReplayIntro, setForceReplayIntro] = useState<boolean>(false);
  const [introProgress, setIntroProgress] = useState<number>(0.0);

  const [{ currentScreen, previousScreen }, setRoute] = useState<{
    currentScreen: ScreenId; previousScreen: ScreenId | null;
  }>({ currentScreen: "start", previousScreen: null });
  const [reportVisited, setReportVisited] = useState(false);
  const [studySession, setStudySession] = useState(0);
  const setCurrentScreen = useCallback((next: ScreenId) => {
    const navigate = () => setRoute(route => route.currentScreen === next ? route : {
      currentScreen: next, previousScreen: route.currentScreen,
    });
    if (next === "dashboard") {
      // Keep the current panels visible while the first lazy report loads.
      React.startTransition(() => {
        setReportVisited(true);
        navigate();
      });
    } else {
      if (next === "upload") setStudySession(id => id || 1);
      navigate();
    }
  }, []);
  const [reportReady, setReportReady] = useState(false);
  const fromInference = reportReady && currentScreen === "dashboard";
  useEffect(() => {
    if (currentScreen !== "dashboard") setReportReady(false);
    if (currentScreen === "processing") void loadDashboard().catch(() => {});
  }, [currentScreen]);
  const [selectedPreset, setSelectedPreset] = useState<ClinicalPresetId>("normal");
  const [selectedFileName, setSelectedFileName] = useState<string>(
    "Stanford_EchoNet_00124_A4C_Normal.mp4"
  );
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [backendSampleName, setBackendSampleName] = useState<string | null>(null);

  const [analyzedResult, setAnalyzedResult] = useState<StudyResult>(
    CLINICAL_PRESETS.normal
  );
  const [studyHistory, setStudyHistory] = useState<StoredStudySummary[]>(loadInitialHistory);

  const [backendStatus, setBackendStatus] = useState<BackendHealthStatus>({
    checking: true,
    online: false,
  });

  const [isValidationOpen, setIsValidationOpen] = useState<boolean>(false);
  const [isPipelineOpen, setIsPipelineOpen] = useState<boolean>(false);
  const [isAboutOpen, setIsAboutOpen] = useState<boolean>(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState<boolean>(false);

  const refreshBackendStatus = useCallback(async () => {
    setBackendStatus((prev) => ({ ...prev, checking: true }));
    const health = await checkBackendHealth();
    setBackendStatus(health);
    if (health.online) warmReferenceStudies();
  }, []);

  useEffect(() => {
    refreshBackendStatus();
  }, [refreshBackendStatus]);

  const anyModalOpen =
    isValidationOpen || isPipelineOpen || isAboutOpen || isPaletteOpen;

  const handleIntroComplete = useCallback(() => {
    setIntroActive(false);
    setForceReplayIntro(false);
    setIntroProgress(1.0);
  }, []);

  const handleReplayIntro = useCallback(() => {
    setCurrentScreen("start");
    setIntroProgress(0.0);
    setForceReplayIntro(true);
    setIntroReplayKey((k) => k + 1);
    setIntroActive(true);
  }, []);

  const handleStartAnalysis = useCallback(() => {
    setCurrentScreen("upload");
  }, []);

  const handleProceedToProcessing = useCallback(
    (
      presetId: ClinicalPresetId,
      fileName: string,
      file: File | null,
      sampleName: string | null
    ) => {
      setSelectedPreset(presetId);
      setSelectedFileName(fileName);
      setUploadedFile(file);
      setBackendSampleName(sampleName);
      setCurrentScreen("processing");
    },
    []
  );

  const handleInferenceFinished = useCallback((result: StudyResult) => {
    setAnalyzedResult(result);

    // Persist compact clinical telemetry summary for side-by-side comparison
    const summary: StoredStudySummary = {
      id: result.id,
      patientHash: result.patientHash,
      timestamp: result.timestamp,
      sourceMode: result.sourceMode,
      lvef: result.lvef,
      edv: result.edv,
      esv: result.esv,
      strokeVolume: result.strokeVolume,
      cardiacOutput: result.cardiacOutput,
      category: result.category,
      categoryLabel: result.categoryLabel,
      volumeCurve: result.volumeCurve,
    };

    setStudyHistory((prev) => {
      const updated = [summary, ...prev.filter((p) => p.id !== summary.id)].slice(0, 12);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota errors
      }
      return updated;
    });

    // Keep the completed meter visible while the report bundle resolves.
    React.startTransition(() => {
      setReportReady(true);
      setCurrentScreen("dashboard");
    });
  }, []);

  const handleNewAnalysis = useCallback(() => {
    setStudySession(id => id + 1);
    setUploadedFile(null);
    setBackendSampleName(null);
    setSelectedFileName("");
    setCurrentScreen("upload");
  }, []);

  useGestureNavigation({
    disabled: introActive || anyModalOpen || currentScreen === "processing",
    onToggleCommandPalette: () => setIsPaletteOpen((o) => !o),
    onSelectScreenIndex: (index) => {
      const order: ScreenId[] = ["start", "upload", "processing", "dashboard"];
      const target = order[index];
      if (!target) return;
      if (target === "processing" && currentScreen !== "processing") return;
      setCurrentScreen(target);
    },
    onSwipeLeft: () => {
      if (currentScreen === "start") setCurrentScreen("upload");
      else if (currentScreen === "upload") setCurrentScreen("dashboard");
    },
    onSwipeRight: () => {
      if (currentScreen === "dashboard") setCurrentScreen("upload");
      else if (currentScreen === "upload") setCurrentScreen("start");
    },
  });


  const reducedMotion = useReducedMotion();
  const { stage, heartOffscreen, highlightRef } = useScreenSlide(currentScreen, reducedMotion);
  const loadingReport = <div role="status" className="m-auto">Loading workstation…</div>;
  const slideExit = { opacity: 0.35, transition: { duration: 0.78, ease: "easeIn" as const } };
  const screenTransition = reducedMotion ? { initial: false as const, transition: { duration: 0 } } : {
    initial: { opacity: 0, y: 10, scale: 0.992 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: -10, scale: 0.992 },
    transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const },
  };

  return (
    <MotionConfig reducedMotion={reducedMotion?"always":"never"}>
    <div className="relative h-screen w-screen overflow-hidden bg-[#050507] text-[#F5F5F7] selection:bg-[#8655FF]/30 selection:text-white">
      {introActive && (
        <IntroOverlay
          key={introReplayKey}
          forceShow={forceReplayIntro}
          onComplete={handleIntroComplete}
          onProgressUpdate={setIntroProgress}
        />
      )}

      <Feedback/>
      <Navbar
        highlightRef={highlightRef}
        currentScreen={currentScreen}
        onNavigate={(screen) => setCurrentScreen(screen)}
        onOpenValidation={() => setIsValidationOpen(true)}
        onOpenPipeline={() => setIsPipelineOpen(true)}
        onOpenAbout={() => setIsAboutOpen(true)}
        onOpenCommandPalette={() => setIsPaletteOpen(true)}
        onRefreshBackend={refreshBackendStatus}
        backendStatus={backendStatus}
        hasResult={Boolean(analyzedResult)}
      />

      <main ref={stage} className="workflow-stage relative isolate grid grid-cols-1 grid-rows-1 pt-16 h-screen w-full overflow-hidden">
        {currentScreen !== "start" && (
          <div className="workflow-ambient no-print" aria-hidden>
            <Atmosphere />
          </div>
        )}
        <React.Suspense fallback={loadingReport}>
        <AnimatePresence mode="sync" custom={fromInference ? "report" : currentScreen}>
          {/* Keep one scene and simulation clock alive. Hidden screens skip WebGL draws. */}
            <motion.div key="screen-start" {...screenTransition}
              data-panel="start" aria-hidden={currentScreen !== "start"}
              className="screen-overview h-full w-full col-start-1 row-start-1 min-w-0 min-h-0">
              <StartScreen
                offscreen={heartOffscreen}
                onStartAnalysis={handleStartAnalysis}
                onOpenPipeline={() => setIsPipelineOpen(true)}
                onOpenValidation={() => setIsValidationOpen(true)}
                onReplayIntro={handleReplayIntro}
                introProgress={introActive ? introProgress : 1.0}
                introActive={introActive}
              />
            </motion.div>

          {/* Only a confirmed New Analysis replaces the mounted study and its playback clock. */}
          {studySession > 0 && (
            <motion.div key="screen-upload" {...screenTransition}
              data-panel="upload" aria-hidden={currentScreen !== "upload"}
              initial={false}
              data-return-study={currentScreen === "upload" && previousScreen === "processing" || undefined}
              className="screen-study h-full w-full col-start-1 row-start-1 min-w-0 min-h-0">
              <UploadScreen
                key={studySession}
                leaving={currentScreen === "processing"}
                onProceedToProcessing={handleProceedToProcessing}
              />
            </motion.div>
          )}

          {currentScreen === "processing" && (
            <motion.div key="screen-processing" {...screenTransition}
              initial={false}
              variants={{ leaveProcessing: (destination: string) => destination === "report"
                ? slideExit : screenTransition.exit ?? {} }}
              exit={reducedMotion ? undefined : "leaveProcessing"}
              className="h-full w-full col-start-1 row-start-1 min-w-0 min-h-0">
              <ProcessingScreen
                presetId={selectedPreset}
                fileName={selectedFileName}
                uploadedFile={uploadedFile}
                backendSampleName={backendSampleName}
                onBack={handleStartAnalysis}
                onInferenceFinished={handleInferenceFinished}
              />
            </motion.div>
          )}

          {reportVisited && (
            <div key="screen-dashboard" data-panel="dashboard" aria-hidden={currentScreen !== "dashboard"}
              data-report-arrival={fromInference || undefined}
              className="h-full w-full col-start-1 row-start-1 min-w-0 min-h-0">
              <DashboardScreen key={analyzedResult.id} active={currentScreen === "dashboard"}
                result={analyzedResult} studyHistory={studyHistory} onNewAnalysis={handleNewAnalysis} />
            </div>
          )}
        </AnimatePresence>
        </React.Suspense>
      </main>

      {isValidationOpen && <React.Suspense fallback={<div role="status" className="fixed inset-0 z-50 grid place-items-center bg-black/60">Loading benchmarks…</div>}>
      <ValidationModal
        isOpen={isValidationOpen}
        onClose={() => setIsValidationOpen(false)}
      /></React.Suspense>}

      <PipelineModal
        isOpen={isPipelineOpen}
        onClose={() => setIsPipelineOpen(false)}
      />

      <AboutModal isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} />

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        onNavigate={(screen) => setCurrentScreen(screen)}
        onOpenPipeline={() => setIsPipelineOpen(true)}
        onOpenValidation={() => setIsValidationOpen(true)}
        onOpenAbout={() => setIsAboutOpen(true)}
        onReplayIntro={handleReplayIntro}
        onPrintReport={
          currentScreen === "dashboard" ? () => window.print() : undefined
        }
        hasResult={Boolean(analyzedResult)}
      />
    </div>
    </MotionConfig>
  );
};

export default App;
