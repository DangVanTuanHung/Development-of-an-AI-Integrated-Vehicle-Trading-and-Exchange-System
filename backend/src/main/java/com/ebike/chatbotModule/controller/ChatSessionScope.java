package com.ebike.chatbotModule.controller;

import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;

public final class ChatSessionScope {
    private ChatSessionScope() {}

    public static boolean signedIn(Authentication auth) {
        return auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken);
    }

    public static ChatbotAskRequest scope(ChatbotAskRequest request, Authentication auth) {
        if (request == null || request.chatId() == null || request.chatId().isBlank()
                || request.chatId().length() > 128) return request == null ? null : request.withChatId(null);
        String namespace = signedIn(auth) ? "user:" + auth.getName().length() + ":" + auth.getName() : "guest:";
        String id = UUID.nameUUIDFromBytes((namespace + request.chatId()).getBytes(StandardCharsets.UTF_8)).toString();
        return request.withChatId(id);
    }
}
