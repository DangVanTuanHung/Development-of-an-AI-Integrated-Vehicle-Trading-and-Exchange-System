package com.ebike.chatbotModule.controller;

import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import static org.junit.jupiter.api.Assertions.*;

class ChatSessionScopeTest {
    @Test
    void accountContextsAreIsolatedFromGuestsAndOtherAccounts() {
        var request = new ChatbotAskRequest("Tìm xe", null, "shared-browser-key");
        var buyer = new UsernamePasswordAuthenticationToken("buyer", null, List.of());
        var seller = new UsernamePasswordAuthenticationToken("seller", null, List.of());
        var buyerRequest = ChatSessionScope.scope(request, buyer);
        assertEquals(buyerRequest.chatId(), ChatSessionScope.scope(request, buyer).chatId());
        assertNotEquals(buyerRequest.chatId(), ChatSessionScope.scope(request, seller).chatId());
        assertNotEquals(buyerRequest.chatId(), ChatSessionScope.scope(request, null).chatId());
        assertNotEquals(buyerRequest.chatId(), ChatSessionScope.scope(buyerRequest, null).chatId());
        assertEquals(request.message(), buyerRequest.message());
    }

    @Test
    void blankAndOversizedIdsDoNotCreateConversationState() {
        assertNull(ChatSessionScope.scope(new ChatbotAskRequest("test", null, ""), null).chatId());
        assertNull(ChatSessionScope.scope(new ChatbotAskRequest("test", null, "x".repeat(129)), null).chatId());
    }
}
