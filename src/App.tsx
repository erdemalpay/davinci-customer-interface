import { Coffee, MessageSquare, Swords, UtensilsCrossed } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { AssistantChat } from "./components/AssistantChat";
import { Button } from "./components/Button";
import { FeedbackModal } from "./components/FeedbackModal";
import { GameMasterCallModal } from "./components/GameMasterCallModal";
import { GenericCard } from "./components/GenericCard";
import { LanguageToggle } from "./components/LanguageToggle";
import { useWebSocket } from "./hooks/useWebSocket";
import { ButtonCallTypeEnum, GmCallReasonEnum, LocationEnum } from "./types";
import {
  changeGmCallRequest,
  recordTableNotice,
  TableNoticeAction,
  QueuePayload,
  useButtonCallMutations,
  useGetQueue,
} from "./utils/api/buttonCall";
import { AssistantButton } from "./utils/api/assistant";
import { useFeedbackMutations } from "./utils/api/feedback";
import { getOrdinal } from "./utils/ordinal";
import { decodeTableUrl } from "./utils/qrEncoding";
import logoUrl from "./assets/images/logo.png";

function App() {
  const { t, i18n } = useTranslation();
  useWebSocket();
  const { encodedTable } = useParams<{
    encodedTable: string;
  }>();

  const decodedData = encodedTable ? decodeTableUrl(encodedTable) : null;

  const [activeRequest, setActiveRequest] = useState<string | null>(null);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [showGameMasterModal, setShowGameMasterModal] = useState(false);
  // The game MeepLeo's button asks a game master to explain.
  const [assistantGame, setAssistantGame] = useState<number>();
  // Call whose "nobody can explain this game" offer the table closed.
  const [dismissedDeclinedCallId, setDismissedDeclinedCallId] =
    useState<number>();
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);
  const { createFeedback } = useFeedbackMutations();
  const { createButtonCall, closeButtonCallFromPanel } = useButtonCallMutations();
  const queue = useGetQueue(
    decodedData?.location ?? 0,
    decodedData?.tableName ?? ""
  );

  // Tell the API once per call that the table's screen showed the "nobody
  // can explain this game" message, so staff can see the table got it.
  const reportedNoticeCallIds = useRef(new Set<number>());
  const shownNoticeCallId =
    queue?.[ButtonCallTypeEnum.GAMEMASTERCALL]?.explainerUnavailable &&
    !showGameMasterModal
      ? queue[ButtonCallTypeEnum.GAMEMASTERCALL].callId
      : undefined;
  useEffect(() => {
    if (
      !decodedData ||
      shownNoticeCallId === undefined ||
      shownNoticeCallId === dismissedDeclinedCallId ||
      reportedNoticeCallIds.current.has(shownNoticeCallId)
    ) {
      return;
    }
    reportedNoticeCallIds.current.add(shownNoticeCallId);
    recordTableNotice(shownNoticeCallId, {
      location: Number(decodedData.location),
      tableName: decodedData.tableName,
      action: TableNoticeAction.SHOWN,
    }).catch((error) => console.error("Error recording notice:", error));
  }, [decodedData, shownNoticeCallId, dismissedDeclinedCallId]);

  if (!encodedTable || !decodedData) {
    return (
      <div className="min-h-screen flex items-center justify-center relative overflow-hidden" style={{ backgroundColor: "#F7F3ED" }}>
        <div
          aria-hidden="true"
          className="pointer-events-none"
          style={{
            position: "absolute",
            inset: 0,
            opacity: 0.07,
            backgroundImage:
              "linear-gradient(45deg, #1F2937 25%, transparent 25%), linear-gradient(-45deg, #1F2937 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1F2937 75%), linear-gradient(-45deg, transparent 75%, #1F2937 75%)",
            backgroundSize: "60px 60px",
            backgroundPosition: "0 0, 0 30px, 30px -30px, -30px 0px",
          }}
        />
        <div className="text-center relative z-10">
<h1 className="text-7xl md:text-9xl font-body font-bold text-davinci-black mb-6">404</h1>
          <p className="text-2xl md:text-4xl font-body text-davinci-black/70">
            {t("errors.invalidParameters")}
          </p>
        </div>
      </div>
    );
  }

  const location = decodedData.location;
  const tableName = decodedData.tableName;

  const getLocationName = (locationId: number): string => {
    switch (locationId) {
      case LocationEnum.BAHCELI:
        return "Bahçeli";
      case LocationEnum.NEORAMA:
        return "Neorama";
      default:
        return "";
    }
  };

  const locationName = getLocationName(Number(location));

  // The table first picks why it needs a game master; the reason (and the
  // game for an explanation) decides who gets assigned.
  const handleGameMasterCall = () => {
    setAssistantGame(undefined);
    setShowGameMasterModal(true);
  };

  const submitGameMasterCall = (reason: GmCallReasonEnum, game?: number) => {
    setShowGameMasterModal(false);
    setActiveRequest("gamemaster");
    createButtonCall({
      location: Number(location),
      type: ButtonCallTypeEnum.GAMEMASTERCALL,
      tableName: tableName,
      gmCallReason: reason,
      ...(game !== undefined && { game }),
      hour: new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    });
    setTimeout(() => setActiveRequest(null), 3000);
  };

  const handleServiceCall = () => {
    setActiveRequest("service");
    createButtonCall({
      location: Number(location),
      type: ButtonCallTypeEnum.ORDERCALL,
      tableName: tableName,
      hour: new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    });
    setTimeout(() => setActiveRequest(null), 3000);
  };

  // MeepLeo's buttons make the same calls as the cards on the page.
  const handleAssistantCall = ({ type, game }: AssistantButton) => {
    if (type === ButtonCallTypeEnum.ORDERCALL) {
      handleServiceCall();
      return;
    }
    setAssistantGame(game);
    setShowGameMasterModal(true);
  };

  const handleCancelRequest = (type: "gamemaster" | "service") => {
    closeButtonCallFromPanel({
      location: Number(location),
      tableName: tableName,
      hour: new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
      type: type === "gamemaster"
        ? ButtonCallTypeEnum.GAMEMASTERCALL
        : ButtonCallTypeEnum.ORDERCALL,
    });
    setActiveRequest(null);
  };

  const handleMenuClick = () => {
    const menuUrl = `https://menu.davinciboardgame.com/${location}`;
    window.location.href = menuUrl;
  };

  const handleFeedbackSubmit = (
    feedback: string,
    rating: number,
    fullName: string,
    phone: string
  ) => {
    createFeedback({
      location: Number(location),
      tableName: tableName,
      starRating: rating,
      comment: feedback,
      ...(fullName && { fullName }),
      ...(phone && { phone }),
    });
    setFeedbackSuccess(true);
    setTimeout(() => {
      setFeedbackSuccess(false);
      setShowFeedbackForm(false);
    }, 2000);
  };

  // Who is coming when someone took the call, otherwise "as soon as we can".
  const queueStatusText = (entry: QueuePayload) =>
    entry.assignedToName
      ? t("queue.assigned", { name: entry.assignedToName })
      : t("queue.soon");

  // Shown instead of the call button while the table waits (on the page and in MeepLeo's chat).
  const queueMessage = (entry?: QueuePayload) => {
    if (entry?.isQueued && (entry.assignedToName || entry.position === 1)) {
      return { text: queueStatusText(entry), isNext: true };
    }
    if (entry?.waitingCount && entry.waitingCount > 0) {
      const place =
        i18n.language === "en"
          ? getOrdinal(entry.waitingCount + 1)
          : `${entry.waitingCount + 1}.`;
      return {
        text: t("queue.waitingCount").replace("{{count}}", place),
        isNext: false,
      };
    }
    return undefined;
  };

  const renderQueueMessage = ({
    text,
    isNext,
  }: NonNullable<ReturnType<typeof queueMessage>>) => (
    <div
      className={`mb-2 text-base font-body font-semibold animate-gentle-bounce ${
        isNext
          ? "text-white md:text-davinci-red"
          : "text-white/80 md:text-davinci-black-deep"
      }`}
    >
      {text}
    </div>
  );

  const gameMasterQueue = queue?.[ButtonCallTypeEnum.GAMEMASTERCALL];
  const serviceQueue = queue?.[ButtonCallTypeEnum.ORDERCALL];
  const gameMasterQueueMessage = queueMessage(gameMasterQueue);
  const serviceQueueMessage = queueMessage(serviceQueue);

  // Everyone who knows the requested game declined: offer another game.
  const declinedCallId =
    gameMasterQueue?.explainerUnavailable &&
    gameMasterQueue.callId !== dismissedDeclinedCallId
      ? gameMasterQueue.callId
      : undefined;

  const reportNotice = (callId: number, action: TableNoticeAction) =>
    recordTableNotice(callId, {
      location: Number(location),
      tableName,
      action,
    }).catch((error) => console.error("Error recording notice:", error));

  const changeGameMasterRequest = (reason: GmCallReasonEnum, game?: number) => {
    if (declinedCallId === undefined) return;
    setDismissedDeclinedCallId(declinedCallId);
    changeGmCallRequest(declinedCallId, {
      location: Number(location),
      tableName,
      gmCallReason: reason,
      ...(game !== undefined && { game }),
    }).catch((error) => console.error("Error changing call:", error));
  };

  return (
    <div className="min-h-dvh flex flex-col relative overflow-hidden" style={{ backgroundColor: "#F7F3ED" }}>
      {/* Checkered background pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none"
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.07,
          backgroundImage:
            "linear-gradient(45deg, #1F2937 25%, transparent 25%), linear-gradient(-45deg, #1F2937 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1F2937 75%), linear-gradient(-45deg, transparent 75%, #1F2937 75%)",
          backgroundSize: "60px 60px",
          backgroundPosition: "0 0, 0 30px, 30px -30px, -30px 0px",
        }}
      />

      {/* Header */}
      <header
        className="relative z-50 w-full h-16 flex items-center px-4 lg:px-8"
        style={{
          background: "linear-gradient(180deg, #111827 0%, #1F2937 100%)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          boxShadow: "0 2px 20px rgba(0,0,0,0.25)",
        }}
      >
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-3">
            <a href="https://davinciboardgame.com">
              <img
                src={logoUrl}
                alt="Da Vinci Logo"
                className="h-10 md:h-12 w-auto object-contain"
              />
            </a>
            <div className="flex flex-col leading-tight">
              <span className="font-display text-white text-lg md:text-xl">
                Da Vinci
              </span>
              <span className="font-body text-white/75 text-xs md:text-sm tracking-[0.08em] uppercase">
                Board Game Cafe
              </span>
            </div>
          </div>
          <LanguageToggle />
        </div>
      </header>

      {/* Main content */}
      <div className="relative z-10 flex flex-col items-center justify-center flex-1 p-3 md:p-6">
        <div className="text-center mb-3 md:mb-12">
          <h1 className="text-2xl md:text-4xl lg:text-5xl font-body font-bold text-davinci-black mb-1 md:mb-4">
            {t("header.title")}
          </h1>
          <p className="text-base md:text-xl font-body text-davinci-black/70">
            {t("header.welcome", { locationName, tableName })}
          </p>
        </div>

        <div
          key={`${
            queue?.[ButtonCallTypeEnum.GAMEMASTERCALL]?.waitingCount ?? ""
          }-${queue?.[ButtonCallTypeEnum.ORDERCALL]?.waitingCount ?? ""}`}
          className="grid grid-cols-2 grid-rows-2 flex-1 max-h-[30rem] md:grid-cols-4 md:grid-rows-none md:flex-none md:max-h-none gap-3 md:gap-6 max-w-5xl w-full"
        >
          <GenericCard
            icon={Swords}
            title={t("gamemaster.title")}
            description={t("gamemaster.description")}
            mobileTitle={t("gamemaster.button")}
            mobileLoadingTitle={t("gamemaster.calling")}
            isLoading={activeRequest === "gamemaster"}
            showWalkingIcon={true}
            onMobileClick={handleGameMasterCall}
            showCancelButton={gameMasterQueue?.isQueued || false}
            onCancelClick={() => handleCancelRequest("gamemaster")}
            cancelButtonText={t("cancel")}
          >
            {gameMasterQueueMessage ? (
              renderQueueMessage(gameMasterQueueMessage)
            ) : (
              <Button
                onClick={handleGameMasterCall}
                disabled={activeRequest === "gamemaster"}
                variant="primary"
                showWalkingIcon={activeRequest === "gamemaster"}
              >
                {activeRequest === "gamemaster"
                  ? t("gamemaster.calling")
                  : t("gamemaster.button")}
              </Button>
            )}
          </GenericCard>

          <GenericCard
            icon={Coffee}
            title={t("service.title")}
            description={t("service.description")}
            mobileTitle={t("service.button")}
            mobileLoadingTitle={t("service.calling")}
            isLoading={activeRequest === "service"}
            showWalkingIcon={true}
            onMobileClick={handleServiceCall}
            showCancelButton={serviceQueue?.isQueued || false}
            onCancelClick={() => handleCancelRequest("service")}
            cancelButtonText={t("cancel")}
          >
            {serviceQueueMessage ? (
              renderQueueMessage(serviceQueueMessage)
            ) : (
              <Button
                onClick={handleServiceCall}
                disabled={activeRequest === "service"}
                variant="primary"
                showWalkingIcon={activeRequest === "service"}
              >
                {activeRequest === "service"
                  ? t("service.calling")
                  : t("service.button")}
              </Button>
            )}
          </GenericCard>

          <div className="col-span-1 md:col-span-1 order-first md:order-none">
            <GenericCard
              icon={UtensilsCrossed}
              title={t("menu.title")}
              description={t("menu.description")}
              mobileTitle={t("menu.button")}
              onMobileClick={handleMenuClick}
            >
              <Button onClick={handleMenuClick} variant="primary">
                {t("menu.button")}
              </Button>
            </GenericCard>
          </div>

          <div className="col-span-1 md:col-span-1">
            <GenericCard
              icon={MessageSquare}
              title={t("feedback.title")}
              description={t("feedback.description")}
              mobileTitle={t("feedback.button")}
              onMobileClick={() => setShowFeedbackForm(true)}
            >
              <Button onClick={() => setShowFeedbackForm(true)} variant="primary">
                {t("feedback.button")}
              </Button>
            </GenericCard>
          </div>
        </div>

        <AssistantChat
          location={Number(location)}
          onCall={handleAssistantCall}
          activeRequest={activeRequest}
          queueMessages={{
            gamemaster: gameMasterQueueMessage?.text,
            service: serviceQueueMessage?.text,
          }}
        />
      </div>

      {showGameMasterModal && (
        <GameMasterCallModal
          location={Number(location)}
          tableName={tableName}
          onClose={() => setShowGameMasterModal(false)}
          onSubmit={submitGameMasterCall}
          assistantGame={assistantGame}
        />
      )}

      {declinedCallId !== undefined && !showGameMasterModal && (
        <GameMasterCallModal
          key={declinedCallId}
          location={Number(location)}
          tableName={tableName}
          explainerDeclined
          declinedReason={gameMasterQueue?.gmCallReason}
          onClose={() => {
            setDismissedDeclinedCallId(declinedCallId);
            reportNotice(declinedCallId, TableNoticeAction.CLOSED);
          }}
          onSubmit={changeGameMasterRequest}
          onCancelCall={() => {
            setDismissedDeclinedCallId(declinedCallId);
            reportNotice(declinedCallId, TableNoticeAction.CANCELLED);
            handleCancelRequest("gamemaster");
          }}
        />
      )}

      <FeedbackModal
        isOpen={showFeedbackForm}
        onClose={() => setShowFeedbackForm(false)}
        onSubmit={handleFeedbackSubmit}
        isSuccess={feedbackSuccess}
      />
    </div>
  );
}

export default App;
