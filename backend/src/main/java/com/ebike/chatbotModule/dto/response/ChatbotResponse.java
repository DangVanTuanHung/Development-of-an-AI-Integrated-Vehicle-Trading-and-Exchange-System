package com.ebike.chatbotModule.dto.response;

import java.util.List;

public record ChatbotResponse(
    String answer,
    String matchedIntent,
    List<ChatbotRecommendationDto> recommendations,
    List<com.ebike.chatbotModule.service.PdfKnowledgeBaseService.KnowledgeSnippet> sources
) {
    public ChatbotResponse(String answer, String matchedIntent, List<ChatbotRecommendationDto> recommendations) {
        this(answer, matchedIntent, recommendations, List.of());
    }
}
