import { Clock, Coffee, Send, Users, X } from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import dieUrl from "../assets/images/meepleo/die.webp";
import pawnUrl from "../assets/images/meepleo/pawn.webp";
import { ButtonCallTypeEnum } from "../types";
import {
  askAssistant,
  AssistantButton,
  AssistantGame,
  AssistantMessage,
  useIsAssistantAvailable,
} from "../utils/api/assistant";
import { Button } from "./Button";
import { Meepleo } from "./Meepleo";

// Limits of the API.
const MAX_MESSAGE_LENGTH = 300;

const CLIENT_ID_KEY = "assistantClientId";
const SUGGESTIONS = ["game", "food", "campaign"];

interface ChatMessage extends AssistantMessage {
  games?: AssistantGame[];
  button?: AssistantButton;
}

const newId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

interface SavedChat {
  conversationId: string;
  messages: ChatMessage[];
  savedAt?: number;
}

// The server forgets a chat after 3 hours, so the tab does too: a customer who opens
// the old tab at home the next day starts a new chat.
const CHAT_LIFETIME_MS = 3 * 60 * 60 * 1000;

// The chat lives in this tab's memory: a reload (phones do it to background tabs)
// brings it back, closing the tab forgets it. One chat per table.
const chatKey = (location: number) => `assistantChat:${location}`;

function loadChat(location: number): SavedChat {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(chatKey(location)) ?? "null",
    ) as SavedChat | null;
    const isFresh = Date.now() - (saved?.savedAt ?? 0) < CHAT_LIFETIME_MS;
    if (isFresh && saved?.conversationId && Array.isArray(saved.messages)) {
      return saved;
    }
  } catch {
    // A broken entry starts a new chat.
  }
  return { conversationId: newId(), messages: [] };
}

// Anonymous id, only used to limit how many messages one browser can send.
function getClientId(): string {
  const saved = localStorage.getItem(CLIENT_ID_KEY);
  if (saved) return saved;
  const id = newId();
  localStorage.setItem(CLIENT_ID_KEY, id);
  return id;
}

// Writes the text out while Meepleo talks. The whole text keeps its place, so nothing jumps.
function TypedText({
  text,
  onEnd,
}: {
  text: string;
  onEnd: () => void;
}): JSX.Element {
  const [length, setLength] = useState(0);
  const isDone = length >= text.length;

  useEffect(() => {
    const timer = setTimeout(
      () => (isDone ? onEnd() : setLength(length + 2)),
      30,
    );
    return () => clearTimeout(timer);
  }, [length, isDone, onEnd]);

  return (
    <>
      {text.slice(0, length)}
      <span className="opacity-0">{text.slice(length)}</span>
    </>
  );
}

type QueueMessages = Partial<Record<"gamemaster" | "service", string>>;

// The page's game master or service button, inside the chat.
function CallButton({
  button,
  activeRequest,
  queueMessages,
  onCall,
}: {
  button: AssistantButton;
  activeRequest: string | null;
  queueMessages: QueueMessages;
  onCall: (button: AssistantButton) => void;
}): JSX.Element {
  const { t } = useTranslation();
  const key =
    button.type === ButtonCallTypeEnum.ORDERCALL ? "service" : "gamemaster";
  const isCalling = activeRequest === key;
  // As on the page: while the table waits, where it is instead of the button.
  if (queueMessages[key]) {
    return (
      <p className="self-start px-4 py-2 rounded-full bg-white/15 text-white text-sm font-semibold">
        {queueMessages[key]}
      </p>
    );
  }
  return (
    <Button
      onClick={() => onCall(button)}
      disabled={isCalling}
      className="self-start !w-auto"
    >
      {isCalling ? t(`${key}.calling`) : t(`${key}.button`)}
    </Button>
  );
}

// One place to ask about games, the menu and campaigns.
export function AssistantChat({
  location,
  onCall,
  activeRequest,
  queueMessages,
}: {
  location: number;
  // The same call as the buttons on the page, so the customer need not leave the chat to find them.
  onCall: (button: AssistantButton) => void;
  // The call just made, as on the page's buttons.
  activeRequest: string | null;
  queueMessages: QueueMessages;
}): JSX.Element | null {
  const { t, i18n } = useTranslation();
  const isAvailable = useIsAssistantAvailable();
  const [isOpen, setIsOpen] = useState(false);
  const [saved] = useState(() => loadChat(location));
  const { conversationId } = saved;
  const [messages, setMessages] = useState<ChatMessage[]>(saved.messages);
  const [draft, setDraft] = useState("");
  const [isWaiting, setIsWaiting] = useState(false);
  const [isTalking, setIsTalking] = useState(false);
  const stopTalking = useCallback(() => setIsTalking(false), []);
  const lastMessageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Opening the page does not reset the clock, only a new message does (as on the server).
    if (messages === saved.messages) return;
    sessionStorage.setItem(
      chatKey(location),
      JSON.stringify({ conversationId, messages, savedAt: Date.now() }),
    );
  }, [location, conversationId, messages, saved]);

  useEffect(() => {
    // The start of a long answer, not its end.
    lastMessageRef.current?.scrollIntoView({ block: "start" });
  }, [messages, isWaiting, isOpen]);

  // An open chat stays open, so the customer can finish reading.
  if (!isAvailable && !isOpen) return null;

  const ask = async (text: string) => {
    if (!text.trim() || isWaiting) return;
    const history: ChatMessage[] = [
      ...messages,
      { role: "user", text: text.trim() },
    ];
    setMessages(history);
    setDraft("");
    setIsTalking(false);
    setIsWaiting(true);
    try {
      const reply = await askAssistant({
        clientId: getClientId(),
        source: "table-qr",
        language: i18n.resolvedLanguage === "en" ? "en" : "tr",
        location,
        conversationId,
        message: text.trim(),
      });
      setMessages([
        ...history,
        {
          role: "assistant",
          text: reply.text,
          games: reply.games,
          button: reply.button,
        },
      ]);
    } catch {
      setMessages([
        ...history,
        { role: "assistant", text: t("assistant.error") },
      ]);
    } finally {
      setIsWaiting(false);
      setIsTalking(true);
    }
  };

  const open = () => setIsOpen(true);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    ask(draft);
  };

  if (!isOpen) {
    return (
      <>
        {/* Lets the last card scroll clear of Meepleo. */}
        <div className="h-32 md:hidden" />
        {createPortal(
          <div className="fixed right-2 bottom-2 z-40 flex items-center gap-3 font-body">
            <button
              onClick={open}
              className="meepleo-greeting relative max-w-[14rem] px-4 py-2 rounded-2xl text-sm bg-white text-davinci-black text-left font-semibold leading-snug shadow-[0_4px_24px_rgba(31,41,55,0.25)] after:absolute after:top-1/2 after:-right-1.5 after:w-4 after:h-4 after:-mt-2 after:rotate-45 after:bg-white"
            >
              {t("assistant.greeting")}
            </button>
            <button
              onClick={open}
              aria-label={t("assistant.title")}
              className="flex-shrink-0 transition-transform active:scale-90"
            >
              <Meepleo
                mood="launcher"
                className="h-28 drop-shadow-[0_4px_8px_rgba(0,0,0,0.35)]"
              />
            </button>
          </div>,
          document.body,
        )}
      </>
    );
  }

  const hasStarted = messages.length > 0;

  // In the body: inside the page content the site header would cover it.
  return createPortal(
    <div
      role="dialog"
      aria-label={t("assistant.title")}
      className="animate-open-chat fixed right-0 bottom-0 z-50 flex flex-col w-full h-dvh md:right-6 md:bottom-6 md:w-[26rem] md:h-[min(44rem,calc(100dvh-3rem))] md:rounded-2xl md:shadow-2xl overflow-hidden bg-meepleo-teal font-body text-davinci-black"
    >
      <div className="flex items-center justify-between px-4 py-2 text-white">
        <h3 className="text-lg font-bold">{t("assistant.title")}</h3>
        <button
          onClick={() => setIsOpen(false)}
          aria-label={t("close")}
          className="p-2 -mr-2"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <div
        aria-live="polite"
        aria-busy={isWaiting}
        className={`flex-1 min-h-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-4 pb-4 flex flex-col gap-3 ${
          hasStarted ? "" : "justify-end items-center"
        }`}
      >
        <p
          className={
            hasStarted
              ? "self-start max-w-[85%] px-4 py-2 rounded-2xl rounded-bl-none bg-white"
              : "relative max-w-xs px-6 py-4 rounded-3xl bg-white text-xl font-bold text-center after:absolute after:left-1/2 after:-bottom-2 after:w-5 after:h-5 after:-ml-2.5 after:rotate-45 after:bg-white"
          }
        >
          {t("assistant.greeting")}
        </p>
        {messages.map((message, index) => (
          <div
            key={index}
            ref={index === messages.length - 1 ? lastMessageRef : undefined}
            className="flex flex-col gap-3"
          >
            <p
              className={`max-w-[85%] px-4 py-2 rounded-2xl whitespace-pre-wrap break-words ${
                message.role === "user"
                  ? "self-end rounded-br-none bg-meepleo-yellow"
                  : "self-start rounded-bl-none bg-white"
              }`}
            >
              {isTalking && index === messages.length - 1 ? (
                <TypedText text={message.text} onEnd={stopTalking} />
              ) : (
                message.text
              )}
            </p>
            {!!message.games?.length && (
              <div className="flex flex-col gap-2">
                {message.games.map((game, order) => (
                  <div
                    key={game.id}
                    style={{ animationDelay: `${order * 90}ms` }}
                    className="animate-deal-card flex gap-3 p-2 rounded-xl bg-white"
                  >
                    {game.image && (
                      <img
                        src={game.image}
                        alt=""
                        className="flex-shrink-0 w-20 h-20 object-contain"
                      />
                    )}
                    <div className="min-w-0 text-sm">
                      <p className="text-base font-bold leading-tight">
                        {game.name}
                      </p>
                      <p className="flex items-center gap-1 my-1">
                        <Users className="w-4 h-4 text-davinci-red" />
                        {t("assistant.players", { players: game.players })}
                        <Clock className="w-4 h-4 ml-2 text-davinci-red" />
                        {t("assistant.minutes", { minutes: game.minutes })}
                      </p>
                      <p className="leading-snug">{game.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {message.button && (
              <CallButton
                button={message.button}
                activeRequest={activeRequest}
                queueMessages={queueMessages}
                onCall={onCall}
              />
            )}
          </div>
        ))}
        {isWaiting && <span className="sr-only">{t("assistant.waiting")}</span>}
      </div>

      {/* Meepleo stands on the input bar and reacts to the conversation. */}
      <div
        className={`flex px-3 ${
          hasStarted ? "items-end gap-2" : "flex-col items-center"
        }`}
      >
        <Meepleo
          mood={
            isWaiting
              ? "thinking"
              : isTalking
                ? "talking"
                : hasStarted
                  ? "answer"
                  : "hello"
          }
          isLookingDown={!!draft}
          className={`flex-shrink-0 origin-bottom-left transition-[height,transform] duration-500 ${
            hasStarted ? "h-24" : "h-[min(16rem,34dvh)]"
          } ${isWaiting ? "scale-[1.35]" : ""}`}
        />
        {isWaiting ? (
          <div
            aria-hidden
            className="meepleo-thought relative w-20 h-14 ml-12 mb-16 rounded-full bg-white"
          >
            <img src={dieUrl} alt="" />
            <img src={pawnUrl} alt="" />
            <Coffee />
          </div>
        ) : (
          <div
            className={`flex gap-2 py-3 ${
              hasStarted ? "min-w-0" : "flex-wrap justify-center"
            }`}
          >
            {SUGGESTIONS.map((key) => (
              <button
                key={key}
                onClick={() => ask(t(`assistant.suggestions.${key}`))}
                className="flex-shrink-0 px-3 py-2 rounded-full bg-white/15 text-white text-sm font-semibold"
              >
                {t(`assistant.${hasStarted ? "topics" : "suggestions"}.${key}`)}
              </button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 p-3 bg-white">
        {/* text-base: iOS zooms the page on inputs smaller than 16px */}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={t("assistant.placeholder")}
          aria-label={t("assistant.placeholder")}
          className="flex-1 min-w-0 px-4 py-3 rounded-full bg-davinci-gray-100 text-base focus:outline-none focus:ring-2 focus:ring-meepleo-teal"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isWaiting}
          aria-label={t("assistant.send")}
          className="flex items-center justify-center w-12 h-12 flex-shrink-0 rounded-full bg-meepleo-yellow disabled:opacity-50"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>,
    document.body,
  );
}
