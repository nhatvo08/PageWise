"use client";

import { AlertCircle } from "lucide-react";
import type { QuizExternalTrigger } from "../types";
import { ManualQuizBuilder } from "./ManualQuizBuilder";
import { QuizGeneratorHeader } from "./QuizGeneratorHeader";
import {
  QuizEmptyState,
  QuizFormBody,
  useQuizPanelController,
} from "./QuizPanelParts";

export interface QuizPanelProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel?: string;
  totalUnits: number;
  externalTrigger?: QuizExternalTrigger | null;
  onConsumeExternalTrigger?: () => void;
  onNavigate: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
  onFlashcardCreated?: () => void;
  onQuizGraded?: () => void;
}

export function QuizPanel({
  documentId,
  currentUnit,
  currentUnitLabel,
  totalUnits,
  externalTrigger,
  onConsumeExternalTrigger,
  onNavigate,
  onAskTutor,
  onFlashcardCreated,
  onQuizGraded,
}: QuizPanelProps) {
  const ctrl = useQuizPanelController({
    documentId,
    currentUnit,
    totalUnits,
    externalTrigger,
    onConsumeExternalTrigger,
    onFlashcardCreated,
    onQuizGraded,
  });

  return (
    <div className="flex h-full flex-col">
      <QuizGeneratorHeader
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        totalUnits={totalUnits}
        quizScope={ctrl.quizScope}
        rangeStart={ctrl.rangeStart}
        rangeEnd={ctrl.rangeEnd}
        bloomLevel={ctrl.bloomLevel}
        quizType={ctrl.quizType}
        count={ctrl.count}
        generating={ctrl.generating || ctrl.grading}
        upgrading={ctrl.upgrading}
        quizzes={ctrl.quizzes}
        activeQuizId={ctrl.activeQuizId}
        activeQuiz={ctrl.activeQuiz}
        onScopeChange={ctrl.setQuizScope}
        onRangeStartChange={ctrl.setRangeStart}
        onRangeEndChange={ctrl.setRangeEnd}
        onBloomChange={ctrl.setBloomLevel}
        onQuizTypeChange={ctrl.setQuizType}
        onCountChange={ctrl.setCount}
        onGenerate={() => void ctrl.runGenerate()}
        onGenerateOffline={() => void ctrl.runGenerateOffline()}
        onOpenManualBuilder={() => ctrl.setShowManualBuilder((prev) => !prev)}
        onUpgradeQuiz={() => void ctrl.runUpgradeQuiz()}
        onSelectQuiz={(id) => {
          if (!ctrl.grading) {
            ctrl.setShowManualBuilder(false);
            ctrl.setActiveQuizId(id);
          }
        }}
      />

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {ctrl.activeQuiz &&
          ctrl.partialQuiz?.id === ctrl.activeQuiz.id &&
          !ctrl.showingResults && (
            <p role="status" className="rounded-lg bg-accent-soft px-3 py-2 text-xs leading-relaxed">
              {ctrl
                .t("quizPartialResult")
                .replace("{actual}", String(ctrl.activeQuiz.questions.length))
                .replace("{requested}", String(ctrl.partialQuiz.requested))}
            </p>
          )}
        {ctrl.errorMsg && (
          <div
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{ctrl.errorMsg}</span>
          </div>
        )}

        {ctrl.showManualBuilder ? (
          <ManualQuizBuilder
            documentId={documentId}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            onCreated={(quizId) => {
              ctrl.setShowManualBuilder(false);
              void ctrl.loadQuizzes().then(() => ctrl.setActiveQuizId(quizId));
            }}
            onCancel={() => ctrl.setShowManualBuilder(false)}
          />
        ) : !ctrl.activeQuiz ? (
          <QuizEmptyState locale={ctrl.locale} />
        ) : (
          <QuizFormBody
            t={ctrl.t}
            locale={ctrl.locale}
            activeQuiz={ctrl.activeQuiz}
            showingResults={ctrl.showingResults}
            grading={ctrl.grading}
            selfGrading={ctrl.selfGrading}
            onSelfGrade={ctrl.submitSelfGrade}
            answers={ctrl.answers}
            confidences={ctrl.confidences}
            revealedHints={ctrl.revealedHints}
            savedMistakeCards={ctrl.savedMistakeCards}
            savingMistakeIds={ctrl.savingMistakeIds}
            batchSavingMistakes={ctrl.batchSavingMistakes}
            batchSaveMsg={ctrl.batchSaveMsg}
            submitAnswers={ctrl.submitAnswers}
            handleBatchSaveMistakes={ctrl.handleBatchSaveMistakes}
            handleCreateFlashcardFromMistake={ctrl.handleCreateFlashcardFromMistake}
            setRetaking={ctrl.setRetaking}
            setAnswers={ctrl.setAnswers}
            setConfidences={ctrl.setConfidences}
            setRevealedHints={ctrl.setRevealedHints}
            onNavigate={onNavigate}
            onAskTutor={onAskTutor}
          />
        )}
      </div>
    </div>
  );
}
