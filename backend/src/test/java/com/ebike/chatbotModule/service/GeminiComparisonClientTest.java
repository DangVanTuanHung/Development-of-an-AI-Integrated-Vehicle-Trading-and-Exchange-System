package com.ebike.chatbotModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import com.ebike.chatbotModule.config.GeminiChatProperties;
import java.time.Duration;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.*;
import org.springframework.web.client.*;

class GeminiComparisonClientTest {
    private final RestTemplate transport = mock(RestTemplate.class);
    private final RestTemplateBuilder builder = mock(RestTemplateBuilder.class, RETURNS_SELF);
    private final GeminiChatProperties properties = new GeminiChatProperties();
    private GeminiChatClient client() {
        properties.setApiKey("unit-test-placeholder");
        properties.setMaxAttempts(1);
        when(builder.build()).thenReturn(transport);
        return new GeminiChatClient(properties, builder);
    }
    private Map<String,Object> answer() {
        return Map.of("candidates",List.of(Map.of("finishReason","STOP","content",
            Map.of("parts",List.of(Map.of("text","{\"recommendedPublicId\":null}"))))));
    }
    @Test void usesDedicatedModelJsonTransportAndBoundedReadTimeout() {
        when(transport.postForObject(anyString(),any(HttpEntity.class),eq(Map.class))).thenReturn(answer());
        assertEquals("{\"recommendedPublicId\":null}",client().generateComparisonJson("system","prompt"));
        verify(builder).setReadTimeout(Duration.ofSeconds(15));
        var request=org.mockito.ArgumentCaptor.forClass(HttpEntity.class);
        verify(transport).postForObject(contains("gemini-3.1-flash-lite:generateContent"),request.capture(),eq(Map.class));
        var body=(Map<?,?>)request.getValue().getBody();
        var generation=(Map<?,?>)body.get("generationConfig");
        assertEquals("application/json",generation.get("responseMimeType"));
        assertEquals(2048,generation.get("maxOutputTokens"));
    }
    @Test void honorsComparisonModelConfiguration() {
        properties.setComparisonModel("comparison-model-test");
        when(transport.postForObject(anyString(),any(HttpEntity.class),eq(Map.class))).thenReturn(answer());
        client().generateComparisonJson("system","prompt");
        verify(transport).postForObject(contains("/comparison-model-test:generateContent"),any(HttpEntity.class),eq(Map.class));
    }
    @Test void fallsBackAfterNetworkTimeoutWithoutRepeatingTheWait() {
        when(transport.postForObject(anyString(),any(HttpEntity.class),eq(Map.class)))
            .thenThrow(new ResourceAccessException("read timeout"));
        assertNull(client().generateComparisonJson("system","prompt"));
        verify(transport).postForObject(anyString(),any(HttpEntity.class),eq(Map.class));
    }
    @Test void retriesOverloadAndRateLimitButStopsAfterTwoAttempts() {
        for (RestClientException error : List.of(new HttpServerErrorException(HttpStatus.SERVICE_UNAVAILABLE),
                HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS,"rate limit",HttpHeaders.EMPTY,new byte[0],null))) {
            reset(transport);
            when(transport.postForObject(anyString(),any(HttpEntity.class),eq(Map.class))).thenThrow(error);
            assertNull(client().generateComparisonJson("system","prompt"));
            verify(transport,times(2)).postForObject(anyString(),any(HttpEntity.class),eq(Map.class));
        }
    }
    @Test void doesNotRetryInvalidCredentialsOrInvalidRequests() {
        for (HttpStatus status : List.of(HttpStatus.UNAUTHORIZED,HttpStatus.FORBIDDEN,HttpStatus.BAD_REQUEST)) {
            reset(transport);
            when(transport.postForObject(anyString(),any(HttpEntity.class),eq(Map.class))).thenThrow(new HttpClientErrorException(status));
            assertNull(client().generateComparisonJson("system","prompt"));
            verify(transport).postForObject(anyString(),any(HttpEntity.class),eq(Map.class));
        }
    }
    @Test void neverExposesTruncatedJsonAndSkipsCallsWhenDisabled() {
        when(transport.postForObject(anyString(),any(HttpEntity.class),eq(Map.class)))
            .thenReturn(Map.of("candidates",List.of(Map.of("finishReason","MAX_TOKENS"))));
        assertNull(client().generateComparisonJson("system","prompt"));
        reset(transport);
        properties.setEnabled(false);
        assertNull(client().generateComparisonJson("system","prompt"));
        verifyNoInteractions(transport);
    }
}
