import { post } from ".";
import { ButtonCallTypeEnum } from "../../types";
import { Paths, useGet } from "./factory";

export interface AssistantMessage {
  role: "user" | "assistant";
  text: string;
}

export interface AssistantGame {
  id: number;
  name: string;
  image?: string;
  players: string;
  minutes: string;
  reason: string;
}

// A call button under the reply; a game master call can name the game to explain.
export interface AssistantButton {
  type: ButtonCallTypeEnum.GAMEMASTERCALL | ButtonCallTypeEnum.ORDERCALL;
  game?: number;
}

// Only the new message is sent: the server keeps the chat by conversationId.
interface AssistantRequest {
  clientId: string;
  conversationId: string;
  source: "table-qr";
  language: "tr" | "en";
  location: number;
  message: string;
}

interface AssistantReply {
  text: string;
  games: AssistantGame[];
  button?: AssistantButton;
}

// The assistant can be turned off from the panel; the chat is hidden then.
export function useIsAssistantAvailable() {
  return (
    useGet<{ available: boolean }>(
      `${Paths.Assistant}/available`,
      undefined,
      true,
    )?.available ?? false
  );
}

export function askAssistant(payload: AssistantRequest) {
  return post<AssistantRequest, AssistantReply>({
    path: `${Paths.Assistant}/chat`,
    payload,
  });
}
