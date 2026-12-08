import { apiClient } from "./client";
import { API_ENDPOINTS } from "./endpoints";
import type { ChatbotAdvisorResponse, ChatbotConversationSummary, ChatbotHistoryMessage, ChatResponse } from "../types";

export const chatbotAPI = {
  sendMessage: async (content: string, chatId?: string) => {
    const response = await apiClient.post<ChatbotAdvisorResponse>(API_ENDPOINTS.chat.message, { message: content, chatId });
    return {
      message: {
        id: crypto.randomUUID(),
        role: "assistant",
        content: response.data.answer,
        createdAt: new Date().toISOString()
      },
      suggestions: response.data.recommendations.map((recommendation) => recommendation.name)
    } satisfies ChatResponse;
  },
  askAdvisor: async (message: string, chatId?: string, context?: { page?: string; currentVehicleId?: string; conversationId?: string }) => {
    const response = await apiClient.post<ChatbotAdvisorResponse>(API_ENDPOINTS.chat.message, { message, chatId, ...context }, { timeout: 35000 });
    return response.data;
  },
  listConversations: async () => (await apiClient.get<ChatbotConversationSummary[]>(API_ENDPOINTS.chat.conversations)).data,
  getConversation: async (chatId: string) => (await apiClient.get<ChatbotHistoryMessage[]>(`${API_ENDPOINTS.chat.conversations}/${encodeURIComponent(chatId)}`)).data,
  importConversation: async (chatId: string, messages: Pick<ChatbotHistoryMessage, "role" | "text" | "recommendations" | "sources">[]) => {
    await apiClient.post(`${API_ENDPOINTS.chat.conversations}/import`, { chatId, messages });
  },
};
