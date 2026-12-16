import { ArrowLeft, BookOpen, HelpCircle, Lightbulb, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { GmCallReasonEnum } from "../types";
import {
  GameAvailability,
  GameAvailabilityStatus,
  checkGameAvailability,
  getTableGame,
  useGetGamesMinimal,
} from "../utils/api/game";

const MAX_GAME_RESULTS = 30;

interface GameMasterCallModalProps {
  location: number;
  tableName: string;
  onClose: () => void;
  onSubmit: (reason: GmCallReasonEnum, game?: number) => void;
  // Everyone who knows the requested game declined the table's call: start
  // by offering another game instead of asking for a reason.
  explainerDeclined?: boolean;
  // What the declined call was for (a question has no other game to pick).
  declinedReason?: GmCallReasonEnum;
  onCancelCall?: () => void;
  // The game MeepLeo talked about: an explanation is for it, no game to pick.
  assistantGame?: number;
}

type Step = "reason" | "game" | "unmet" | "declined" | "questionGame";

// Mounted only while open, so the game list is fetched on demand.
export function GameMasterCallModal({
  location,
  tableName,
  onClose,
  onSubmit,
  explainerDeclined = false,
  declinedReason,
  onCancelCall,
  assistantGame,
}: GameMasterCallModalProps): JSX.Element {
  const { t } = useTranslation();
  const firstStep: Step = explainerDeclined ? "declined" : "reason";
  const [step, setStep] = useState<Step>(firstStep);
  const [search, setSearch] = useState("");
  const [selectedGame, setSelectedGame] = useState<number>();
  const [availability, setAvailability] = useState<GameAvailability>();
  const [isChecking, setIsChecking] = useState(false);
  // A question: the game it's about. The table confirms its current game or
  // picks the one it plays.
  const [isQuestion, setIsQuestion] = useState(false);
  const [tableGame, setTableGame] = useState<number>();
  const games = useGetGamesMinimal();
  const tableGameName = games.find((g) => g._id === tableGame)?.name;

  // Before calling for an explanation or a question about a game, check
  // whether someone who knows the game is free; otherwise let the table wait
  // in line or pick another game.
  const handleGameSelect = async (game: number) => {
    const reason = isQuestion
      ? GmCallReasonEnum.QUESTION
      : GmCallReasonEnum.EXPLANATION;
    setIsChecking(true);
    try {
      const result = await checkGameAvailability({
        location,
        tableName,
        game,
        gmCallReason: reason,
      });
      if (result.status === GameAvailabilityStatus.AVAILABLE) {
        onSubmit(reason, game);
        return;
      }
      setSelectedGame(game);
      setAvailability(result);
      setStep("unmet");
    } catch {
      // Still call; the API keeps the request waiting for someone who
      // knows the game.
      onSubmit(reason, game);
    } finally {
      setIsChecking(false);
    }
  };

  const reasons = [
    {
      reason: GmCallReasonEnum.RECOMMENDATION,
      icon: Lightbulb,
      label: t("gamemaster.reasons.recommendation"),
    },
    {
      reason: GmCallReasonEnum.EXPLANATION,
      icon: BookOpen,
      label: t("gamemaster.reasons.explanation"),
    },
    {
      reason: GmCallReasonEnum.QUESTION,
      icon: HelpCircle,
      label: t("gamemaster.reasons.question"),
    },
  ];

  const handleQuestion = async () => {
    setIsChecking(true);
    setIsQuestion(true);
    try {
      const { game } = await getTableGame(location, tableName);
      if (game) {
        setTableGame(game);
        setStep("questionGame");
        return;
      }
      setStep("game");
    } catch {
      // Still call; the game master asks which game.
      onSubmit(GmCallReasonEnum.QUESTION);
    } finally {
      setIsChecking(false);
    }
  };

  const handleReason = (reason: GmCallReasonEnum) => {
    if (reason === GmCallReasonEnum.EXPLANATION) {
      setIsQuestion(false);
      if (assistantGame !== undefined) {
        handleGameSelect(assistantGame);
        return;
      }
      setStep("game");
      return;
    }
    if (reason === GmCallReasonEnum.QUESTION) {
      handleQuestion();
      return;
    }
    onSubmit(reason);
  };

  const goBack = () => {
    if (step === "unmet")
      setStep(
        isQuestion && selectedGame === tableGame ? "questionGame" : "game",
      );
    else if (step === "game" && isQuestion && tableGame)
      setStep("questionGame");
    else setStep(firstStep);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
      <div
        role="dialog"
        aria-modal="true"
        className="rounded-2xl p-6 md:p-8 max-w-md w-full shadow-2xl max-h-[85vh] flex flex-col"
        style={{
          backgroundColor: "#F7F3ED",
          border: "1px solid rgba(31, 41, 55, 0.12)",
        }}
      >
        <div className="flex items-center justify-between mb-5 gap-2">
          {step !== firstStep ? (
            <button
              onClick={goBack}
              aria-label={t("back")}
              className="p-1 -ml-1 text-davinci-black/70 hover:text-davinci-black"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
          ) : (
            <span className="w-6" />
          )}
          <h3 className="text-xl md:text-2xl font-body font-bold text-davinci-black text-center flex-1">
            {step === "reason"
              ? t("gamemaster.chooseReason")
              : step === "questionGame"
                ? t("gamemaster.question.title")
                : step === "game"
                  ? isQuestion
                    ? t("gamemaster.question.chooseGame")
                    : t("gamemaster.chooseGame")
                  : step === "declined"
                    ? declinedReason === GmCallReasonEnum.QUESTION
                      ? t("gamemaster.question.nobody")
                      : t("gamemaster.declined.title")
                    : isQuestion
                      ? t("gamemaster.question.nobody")
                      : availability?.status ===
                          GameAvailabilityStatus.UNAVAILABLE
                        ? t("gamemaster.unmet.titleToday")
                        : t("gamemaster.unmet.title")}
          </h3>
          <button
            onClick={onClose}
            aria-label={t("close")}
            className="p-1 -mr-1 text-davinci-black/70 hover:text-davinci-black"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {step === "declined" && declinedReason === GmCallReasonEnum.QUESTION ? (
          <div className="flex flex-col gap-3">
            <p className="font-body text-davinci-black/80 text-center mb-2">
              {t("gamemaster.question.declined")}
            </p>
            <button
              onClick={onClose}
              className="w-full rounded-xl px-4 py-4 font-body font-semibold text-white transition-transform active:scale-[0.98]"
              style={{ background: "#1F2937" }}
            >
              {t("gamemaster.question.keepWaiting")}
            </button>
            {onCancelCall && (
              <button
                onClick={onCancelCall}
                className="w-full rounded-xl px-4 py-3 font-body text-davinci-black/70 underline"
              >
                {t("gamemaster.declined.cancelCall")}
              </button>
            )}
          </div>
        ) : step === "declined" ? (
          <div className="flex flex-col gap-3">
            <p className="font-body text-davinci-black/80 text-center mb-2">
              {t("gamemaster.declined.message")}
            </p>
            <button
              onClick={() => setStep("game")}
              className="w-full rounded-xl px-4 py-4 font-body font-semibold text-white transition-transform active:scale-[0.98]"
              style={{ background: "#1F2937" }}
            >
              {t("gamemaster.unmet.pickAnotherGame")}
            </button>
            <button
              onClick={() => onSubmit(GmCallReasonEnum.RECOMMENDATION)}
              className="w-full rounded-xl px-4 py-4 font-body font-semibold border border-davinci-black/30 text-davinci-black transition-transform active:scale-[0.98]"
            >
              {t("gamemaster.reasons.recommendation")}
            </button>
            {onCancelCall && (
              <button
                onClick={onCancelCall}
                className="w-full rounded-xl px-4 py-3 font-body text-davinci-black/70 underline"
              >
                {t("gamemaster.declined.cancelCall")}
              </button>
            )}
          </div>
        ) : step === "questionGame" ? (
          <div className="flex flex-col gap-3">
            <p className="font-body text-davinci-black/80 text-center mb-2">
              {t("gamemaster.question.message", {
                game: tableGameName ?? "",
              })}
            </p>
            <button
              onClick={() => tableGame && handleGameSelect(tableGame)}
              disabled={isChecking}
              className="w-full rounded-xl px-4 py-4 font-body font-semibold text-white transition-transform active:scale-[0.98]"
              style={{ background: "#1F2937" }}
            >
              {t("gamemaster.question.yes", { game: tableGameName ?? "" })}
            </button>
            <button
              onClick={() => setStep("game")}
              className="w-full rounded-xl px-4 py-4 font-body font-semibold border border-davinci-black/30 text-davinci-black transition-transform active:scale-[0.98]"
            >
              {t("gamemaster.question.otherGame")}
            </button>
          </div>
        ) : step === "reason" ? (
          <div className="flex flex-col gap-3">
            {reasons.map(({ reason, icon: Icon, label }) => (
              <button
                key={reason}
                onClick={() => handleReason(reason)}
                disabled={isChecking}
                className="flex items-center gap-3 w-full rounded-xl px-4 py-4 text-left font-body font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                style={{ background: "#1F2937" }}
              >
                <Icon className="w-6 h-6 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        ) : step === "game" ? (
          <GamePicker
            search={search}
            onSearch={setSearch}
            onSelect={handleGameSelect}
            disabled={isChecking}
          />
        ) : (
          <UnmetRequestChoice
            availability={availability!}
            isQuestion={isQuestion}
            onClose={onClose}
            onWait={() =>
              onSubmit(
                isQuestion
                  ? GmCallReasonEnum.QUESTION
                  : GmCallReasonEnum.EXPLANATION,
                selectedGame,
              )
            }
            onPickAnotherGame={() => setStep("game")}
            onAskRecommendation={() =>
              onSubmit(GmCallReasonEnum.RECOMMENDATION)
            }
          />
        )}
      </div>
    </div>
  );
}

function UnmetRequestChoice({
  availability,
  isQuestion,
  onWait,
  onPickAnotherGame,
  onAskRecommendation,
  onClose,
}: {
  availability: GameAvailability;
  // A question about the game the table plays: no other game to pick.
  isQuestion: boolean;
  onWait: () => void;
  onPickAnotherGame: () => void;
  onAskRecommendation: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // Only when someone who knows the game is in the cafe but busy. Someone
  // arriving later isn't mentioned: for the table nobody knows it right now.
  const canWait = availability.status === GameAvailabilityStatus.BUSY;
  const message = isQuestion
    ? canWait
      ? t("gamemaster.question.busy")
      : t("gamemaster.question.unavailable")
    : availability.status === GameAvailabilityStatus.BUSY
      ? t("gamemaster.unmet.busy")
      : availability.status === GameAvailabilityStatus.LATER
        ? t("gamemaster.unmet.later")
        : t("gamemaster.unmet.unavailable");

  const buttonClass =
    "w-full rounded-xl px-4 py-4 font-body font-semibold transition-transform active:scale-[0.98]";
  return (
    <div className="flex flex-col gap-3">
      <p className="font-body text-davinci-black/80 text-center mb-2">
        {message}
      </p>
      {canWait && (
        <button
          onClick={onWait}
          className={`${buttonClass} text-white`}
          style={{ background: "#1F2937" }}
        >
          {t("gamemaster.unmet.wait")}
        </button>
      )}
      {isQuestion ? (
        <button
          onClick={onClose}
          className={`${buttonClass} ${
            canWait
              ? "border border-davinci-black/30 text-davinci-black"
              : "text-white"
          }`}
          style={canWait ? undefined : { background: "#1F2937" }}
        >
          {canWait ? t("cancel") : t("close")}
        </button>
      ) : (
        <button
          onClick={onPickAnotherGame}
          className={`${buttonClass} ${
            canWait
              ? "border border-davinci-black/30 text-davinci-black"
              : "text-white"
          }`}
          style={canWait ? undefined : { background: "#1F2937" }}
        >
          {t("gamemaster.unmet.pickAnotherGame")}
        </button>
      )}
      {!canWait && !isQuestion && (
        <button
          onClick={onAskRecommendation}
          className={`${buttonClass} border border-davinci-black/30 text-davinci-black`}
        >
          {t("gamemaster.reasons.recommendation")}
        </button>
      )}
    </div>
  );
}

function GamePicker({
  search,
  onSearch,
  onSelect,
  disabled,
}: {
  search: string;
  onSearch: (value: string) => void;
  onSelect: (game: number) => void;
  disabled: boolean;
}) {
  const { t, i18n } = useTranslation();
  const games = useGetGamesMinimal();

  const results = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(i18n.language);
    if (!query) return [];
    return games
      .filter((game) =>
        game.name.toLocaleLowerCase(i18n.language).includes(query),
      )
      .slice(0, MAX_GAME_RESULTS);
  }, [games, search, i18n.language]);

  return (
    <div className="flex flex-col min-h-0">
      <input
        autoFocus
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        placeholder={t("gamemaster.searchGame")}
        className="w-full rounded-xl border border-davinci-black/20 bg-white px-4 py-3 font-body text-davinci-black focus:outline-none focus:ring-2 focus:ring-davinci-black/40"
      />
      <ul className="mt-3 overflow-y-auto min-h-0 flex-1">
        {results.map((game) => (
          <li key={game._id}>
            <button
              onClick={() => onSelect(game._id)}
              disabled={disabled}
              className="w-full text-left px-4 py-3 rounded-lg font-body text-davinci-black hover:bg-davinci-black/5 active:bg-davinci-black/10 disabled:opacity-50"
            >
              {game.name}
            </button>
          </li>
        ))}
      </ul>
      {search.trim() && results.length === 0 && (
        <p className="mt-3 text-center font-body text-davinci-black/60">
          {t("gamemaster.noGameFound")}
        </p>
      )}
    </div>
  );
}
