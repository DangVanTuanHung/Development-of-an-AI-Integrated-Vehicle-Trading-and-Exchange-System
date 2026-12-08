package com.ebike.chatbotModule.service;

import com.ebike.chatbotModule.config.GeminiChatProperties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpStatus;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.client.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class GeminiVisionRetryTest {
    private GeminiChatClient client(RestTemplate transport) {
        var properties = new GeminiChatProperties();
        properties.setApiKey("test-placeholder");
        properties.setMaxAttempts(1); // Production text retry setting must not disable vision recovery.
        var builder = mock(RestTemplateBuilder.class, RETURNS_SELF);
        when(builder.build()).thenReturn(transport);
        return new GeminiChatClient(properties, builder);
    }
    private String analyze(RestTemplate transport) {
        return client(transport).generateWithMedia("system", "identify vehicle",
            List.of(new MockMultipartFile("files", "vehicle.png", "image/png", new byte[]{1, 2, 3})));
    }
    @Test void recoversFromOverloadAndResendsMedia() {
        var transport = mock(RestTemplate.class);
        var response = Map.of("candidates", List.of(Map.of("finishReason", "STOP", "content",
            Map.of("parts", List.of(Map.of("text", "{\"brand\":\"Honda\"}"))))));
        when(transport.postForObject(anyString(), any(HttpEntity.class), eq(Map.class)))
            .thenThrow(new HttpServerErrorException(HttpStatus.SERVICE_UNAVAILABLE)).thenReturn(response);
        assertEquals("{\"brand\":\"Honda\"}", analyze(transport));
        var requests = org.mockito.ArgumentCaptor.forClass(HttpEntity.class);
        verify(transport, times(2)).postForObject(anyString(), requests.capture(), eq(Map.class));
        assertEquals(requests.getAllValues().get(0).getBody(), requests.getAllValues().get(1).getBody());
        assertTrue(requests.getValue().getBody().toString().contains("inlineData"));
        verify(transport).postForObject(contains("gemini-3.1-flash-lite:generateContent"), any(HttpEntity.class), eq(Map.class));
    }
    @Test void stopsAfterSecondTemporaryFailure() {
        var transport = mock(RestTemplate.class);
        when(transport.postForObject(anyString(), any(HttpEntity.class), eq(Map.class)))
            .thenThrow(new HttpServerErrorException(HttpStatus.SERVICE_UNAVAILABLE));
        assertNull(analyze(transport));
        verify(transport, times(2)).postForObject(anyString(), any(HttpEntity.class), eq(Map.class));
    }
    @Test void visionCanUseItsOwnModelWhenTextIsDisabled() {
        var properties = new GeminiChatProperties();
        properties.setApiKey("test-placeholder");
        properties.setEnabled(false);
        Binder
            .get(new MockEnvironment().withProperty("gemini.vision-enabled", "true"))
            .bind("gemini", Bindable.ofInstance(properties));
        properties.setVisionModel("gemini-3.1-flash-lite");

        var transport = mock(RestTemplate.class);
        var builder = mock(RestTemplateBuilder.class, RETURNS_SELF);
        when(builder.build()).thenReturn(transport);
        when(transport.postForObject(anyString(), any(HttpEntity.class), eq(Map.class)))
            .thenReturn(Map.of("candidates", List.of(Map.of("finishReason", "STOP", "content",
                Map.of("parts", List.of(Map.of("text", "{\"categorySlug\":\"xe-thuong-mai\"}")))))));

        var client = new GeminiChatClient(properties, builder);
        assertFalse(client.isConfigured());
        assertEquals("{\"categorySlug\":\"xe-thuong-mai\"}", client.generateWithMedia("system", "identify vehicle",
            List.of(new MockMultipartFile("files", "truck.jpg", "image/jpeg", new byte[]{1, 2, 3}))));
        verify(transport).postForObject(contains("gemini-3.1-flash-lite:generateContent"), any(HttpEntity.class), eq(Map.class));
    }

    @Test void sendsOnlyTheRelayCredentialToTheVisionRelay() {
        var properties = new GeminiChatProperties();
        properties.setEnabled(false);
        properties.setVisionEnabled(true);
        properties.setVisionRelayUrl("https://test.supabase.co/functions/v1/motionx-vision");
        properties.setVisionRelayToken("test-relay-token");
        var transport = mock(RestTemplate.class);
        var builder = mock(RestTemplateBuilder.class, RETURNS_SELF);
        when(builder.build()).thenReturn(transport);
        when(transport.postForObject(anyString(), any(HttpEntity.class), eq(Map.class)))
            .thenReturn(Map.of("candidates", List.of(Map.of("finishReason", "STOP", "content",
                Map.of("parts", List.of(Map.of("text", "{\"categorySlug\":\"xe-thuong-mai\"}")))))));
        var client = new GeminiChatClient(properties, builder);

        assertEquals("{\"categorySlug\":\"xe-thuong-mai\"}", client.generateWithMedia("system", "identify vehicle",
            List.of(new MockMultipartFile("files", "truck.png", "image/png", new byte[]{1, 2, 3}))));
        var request = org.mockito.ArgumentCaptor.forClass(HttpEntity.class);
        verify(transport).postForObject(eq(properties.getVisionRelayUrl()), request.capture(), eq(Map.class));
        assertEquals("test-relay-token", request.getValue().getHeaders().getFirst("x-motionx-vision-token"));
        assertFalse(request.getValue().getHeaders().containsKey("x-goog-api-key"));
    }

    @Test void doesNotRetryInvalidCredentials() {
        var transport = mock(RestTemplate.class);
        when(transport.postForObject(anyString(), any(HttpEntity.class), eq(Map.class)))
            .thenThrow(new HttpClientErrorException(HttpStatus.FORBIDDEN));
        assertNull(analyze(transport));
        verify(transport).postForObject(anyString(), any(HttpEntity.class), eq(Map.class));
    }
}