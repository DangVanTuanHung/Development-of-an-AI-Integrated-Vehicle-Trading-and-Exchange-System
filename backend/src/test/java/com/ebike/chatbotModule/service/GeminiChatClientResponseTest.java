package com.ebike.chatbotModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import com.ebike.chatbotModule.config.GeminiChatProperties;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpEntity;
import java.util.*;
import org.junit.jupiter.api.Test;

class GeminiChatClientResponseTest {
    private Map<String, Object> response(String reason, List<Map<String, Object>> parts) {
        return Map.of("candidates", List.of(Map.of("finishReason", reason, "content", Map.of("parts", parts))));
    }
    @Test void joinsVisiblePartsAndDoesNotExposeThoughts() {
        var data = response("STOP", List.of(Map.of("thought", true, "text", "internal"),
            Map.of("text", "Phần một."), Map.of("text", "Phần hai.")));
        assertEquals("Phần một.\nPhần hai.", GeminiChatClient.extractText(data));
    }
    @Test void blockedTruncatedOrEmptyResponsesAreNotPresentedAsAnswers() {
        for (String reason : List.of("MAX_TOKENS", "SAFETY", "RECITATION"))
            assertNull(GeminiChatClient.extractText(response(reason, List.of(Map.of("text", "Câu bị cắt")))));
        assertNull(GeminiChatClient.extractText(response("STOP", List.of())));
        assertNull(GeminiChatClient.extractText(Map.of()));
    }

    private GeminiChatClient client(RestTemplate transport) {
        var properties = new GeminiChatProperties();
        properties.setApiKey("unit-test-placeholder");
        var builder = mock(RestTemplateBuilder.class, RETURNS_SELF);
        when(builder.build()).thenReturn(transport);
        return new GeminiChatClient(properties, builder);
    }

    @Test void retriesTemporaryServiceFailureOnce() {
        var transport = mock(RestTemplate.class);
        when(transport.postForObject(anyString(), any(HttpEntity.class), eq(Map.class)))
            .thenThrow(new HttpServerErrorException(HttpStatus.SERVICE_UNAVAILABLE))
            .thenReturn(response("STOP", List.of(Map.of("text", "Tư vấn hoàn chỉnh."))));
        assertEquals("Tư vấn hoàn chỉnh.", client(transport).generateConversationAnswer("system", "question"));
        verify(transport, times(2)).postForObject(anyString(), any(HttpEntity.class), eq(Map.class));
    }

    @Test void doesNotRetryInvalidCredentialsOrLoopOnServiceFailure() {
        var transport = mock(RestTemplate.class);
        when(transport.postForObject(anyString(), any(HttpEntity.class), eq(Map.class)))
            .thenThrow(new HttpClientErrorException(HttpStatus.UNAUTHORIZED));
        assertNull(client(transport).generateConversationAnswer("system", "question"));
        verify(transport).postForObject(anyString(), any(HttpEntity.class), eq(Map.class));
        reset(transport);
        when(transport.postForObject(anyString(), any(HttpEntity.class), eq(Map.class)))
            .thenThrow(new HttpServerErrorException(HttpStatus.SERVICE_UNAVAILABLE));
        assertNull(client(transport).generateConversationAnswer("system", "question"));
        verify(transport, times(2)).postForObject(anyString(), any(HttpEntity.class), eq(Map.class));
    }
}
