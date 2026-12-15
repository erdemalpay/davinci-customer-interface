import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { post } from ".";
import {
  ButtonCall,
  CloseButtonCallInput,
  FormElementsState,
  ScreenButtonCall,
  GmCallReasonEnum,
} from "../../types";
import { Paths, useGet, useGetList, useMutationApi } from "./factory";

const baseUrl = `${Paths.ButtonCalls}`;

const ACTIVE_CALLS_REFETCH_INTERVAL = 10000;

export interface ButtonCallsPayload {
  data: ButtonCall[];
  totalNumber: number;
  totalPages: number;
  page: number;
  limit: number;
}

interface UpdateButtonCallPayload {
  location: number;
  tableName: string;
  hour: string;
  type?: string;
}

export interface ButtonCallInput extends ButtonCall {
  hour: string;
}
export interface QueuePayload {
  isQueued: boolean;
  position: number;
  waitingCount: number;
  totalActive: number;
  callId?: number;
  // Everyone who knows the requested game declined the call.
  explainerUnavailable?: boolean;
  // First name of whoever is coming to the table.
  assignedToName?: string;
  // What the table's game master call is for.
  gmCallReason?: GmCallReasonEnum;
}
export type QueueResponse = Record<string, QueuePayload>;

// Replaces the reason / game of the table's open game master call, keeping
// its place in the queue.
export function changeGmCallRequest(
  callId: number,
  payload: {
    location: number;
    tableName: string;
    gmCallReason: string;
    game?: number;
  }
) {
  return post<typeof payload, ButtonCall>({
    path: `${baseUrl}/${callId}/change-request`,
    payload,
  });
}

// What the table did with the "nobody can explain this game" message.
export enum TableNoticeAction {
  SHOWN = "SHOWN",
  CLOSED = "CLOSED",
  CANCELLED = "CANCELLED",
}

export function recordTableNotice(
  callId: number,
  payload: { location: number; tableName: string; action: TableNoticeAction }
) {
  return post<typeof payload, ButtonCall>({
    path: `${baseUrl}/${callId}/table-notice`,
    payload,
  });
}

export function useButtonCallMutations() {
  const { createItem: createButtonCall } = useMutationApi<ButtonCallInput>({
    baseQuery: baseUrl,
  });

  const closeButtonCallFromPanel = (payload: CloseButtonCallInput) => {
    return post<CloseButtonCallInput, ButtonCall>({
      path: `${baseUrl}/close-from-customer`,
      payload,
    });
  };

  return { createButtonCall, closeButtonCallFromPanel };
}
export function useGetQueue(location: number, tableName: string) {
  const queryString = new URLSearchParams({
    location: String(location),
    tableName: tableName ?? "",
  }).toString();

  const url = `${baseUrl}/queue?${queryString}`;
  return useGet<QueueResponse>(
    url,
    [baseUrl, "queue", location, tableName],
    true,
    ACTIVE_CALLS_REFETCH_INTERVAL
  );
}

// Today's active calls of a location for the cafe TV screen, with only the
// fields customers may see.
export function useGetScreenButtonCalls(location: number) {
  return useGetList<ScreenButtonCall>(
    `${Paths.ButtonCalls}/screen?location=${location}`,
    [`${Paths.ButtonCalls}`, "screen", location],
    true,
    ACTIVE_CALLS_REFETCH_INTERVAL
  );
}

export function useGetButtonCalls() {
  return useGetList<ButtonCall>(Paths.ButtonCalls);
}

export function useGetQueryButtonCalls(
  page: number,
  limit: number,
  filters: FormElementsState
) {
  const parts = [
    `page=${page}`,
    `limit=${limit}`,
    filters.location && `location=${filters.location}`,
    filters.cancelledBy.length > 0 &&
      `cancelledBy=${filters.cancelledBy.join(",")}`,
    filters.tableName && `tableName=${filters.tableName}`,
    filters.date && `date=${filters.date}`,
    filters.before && `before=${filters.before}`,
    filters.after && `after=${filters.after}`,
    filters.type.length > 0 && `type=${filters.type.join(",")}`,
    filters.sort && `sort=${filters.sort}`,
    filters.asc !== undefined && `asc=${filters.asc}`,
    filters.search && `search=${filters.search.trim()}`,
  ];

  const queryString = parts.filter(Boolean).join("&");
  const url = `${baseUrl}/query?${queryString}`;

  return useGet<ButtonCallsPayload>(url, [url, page, limit, filters], true);
}

export function finishButtonCall({
  location,
  tableName,
  hour,
  type,
}: UpdateButtonCallPayload): Promise<ButtonCall> {
  return post<UpdateButtonCallPayload, ButtonCall>({
    path: `${Paths.ButtonCalls}/close-from-panel`,
    payload: {
      location: location,
      tableName: tableName,
      hour: hour,
      type: type,
    },
  });
}

export function useFinishButtonCallMutation(location: number) {
  const today = new Date().toISOString().split("T")[0];
  const queryClient = useQueryClient();
  const queryKey = [Paths.ButtonCalls, location, today];

  return useMutation({
    mutationFn: finishButtonCall,
    onMutate: async ({ tableName }) => {
      await queryClient.cancelQueries({ queryKey });

      const previousButtonCalls =
        queryClient.getQueryData<ButtonCall[]>(queryKey) || [];

      const updatedButtonCalls = [...previousButtonCalls];

      for (let i = 0; i < updatedButtonCalls.length; i++) {
        if (updatedButtonCalls[i].tableName === tableName) {
          updatedButtonCalls[i] = {
            ...updatedButtonCalls[i],
          };
        }
      }

      queryClient.setQueryData(queryKey, updatedButtonCalls);

      return { previousButtonCalls };
    },
    onError: (_err: unknown, _newButtonCall, context) => {
      const previousButtonCallContext = context as {
        previousButtonCalls: ButtonCall[];
      };
      if (previousButtonCallContext?.previousButtonCalls) {
        const { previousButtonCalls } = previousButtonCallContext;
        queryClient.setQueryData<ButtonCall[]>(queryKey, previousButtonCalls);
      }
      const errorMessage =
        (_err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "An unexpected error occurred";
      setTimeout(() => toast.error(errorMessage), 200);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });
}
