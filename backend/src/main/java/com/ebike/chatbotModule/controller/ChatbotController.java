package com.ebike.chatbotModule.controller;

import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import com.ebike.chatbotModule.dto.response.ChatbotDebugResponse;
import com.ebike.chatbotModule.dto.response.ChatbotResponse;
import com.ebike.chatbotModule.service.ChatbotService;
import com.ebike.chatbotModule.service.ChatbotHistoryService;
import com.ebike.chatbotModule.service.ChatbotConversationService;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/chatbot")
public class ChatbotController {

    private final ChatbotService chatbotService;
    private final ChatbotHistoryService history;
    private final ChatbotConversationService conversation;

    public ChatbotController(ChatbotService chatbotService, ChatbotHistoryService history, ChatbotConversationService conversation) {
        this.chatbotService = chatbotService;
        this.history = history;
        this.conversation = conversation;
    }

    @PostMapping("/ask")
    public ChatbotResponse ask(Authentication auth, @RequestBody ChatbotAskRequest request) {
        ChatbotAskRequest effective = request;
        if (signedIn(auth) && request != null && request.chatId() != null && !request.chatId().isBlank()) {
            String scopedId = UUID.nameUUIDFromBytes((auth.getName().length() + ":" + auth.getName() + request.chatId()).getBytes(StandardCharsets.UTF_8)).toString();
            conversation.seed(scopedId, history.messages(auth.getName(), request.chatId()).stream()
                .map(row -> new ChatbotConversationService.Turn(row.role(), row.text())).toList());
            effective = new ChatbotAskRequest(request.message(), request.content(), scopedId, request.page(),
                request.currentVehicleId(), request.currentUserId(), request.conversationId());
        }
        ChatbotResponse response = chatbotService.ask(effective);
        if (signedIn(auth)) history.record(auth.getName(), request, response);
        return response;
    }

    @GetMapping("/conversations")
    public List<ChatbotHistoryService.ConversationSummary> conversations(Authentication auth) {
        return history.list(auth.getName());
    }

    @GetMapping("/conversations/{chatId}")
    public List<ChatbotHistoryService.HistoryMessage> messages(Authentication auth, @PathVariable String chatId) {
        return history.messages(auth.getName(), chatId);
    }

    @PostMapping("/conversations/import")
    public void importHistory(Authentication auth, @RequestBody ChatbotHistoryService.ImportRequest request) {
        history.importHistory(auth.getName(), request);
    }

    private boolean signedIn(Authentication auth) {
        return auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken);
    }

    @PostMapping("/debug")
    public ChatbotDebugResponse debug(@RequestBody ChatbotAskRequest request) {
        return chatbotService.debug(request);
    }
}
