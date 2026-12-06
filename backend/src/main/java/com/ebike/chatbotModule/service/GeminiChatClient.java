package com.ebike.chatbotModule.service;

import com.ebike.chatbotModule.config.GeminiChatProperties;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Base64;
import org.springframework.web.multipart.MultipartFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

@Component
public class GeminiChatClient {

    private static final Logger LOGGER = LoggerFactory.getLogger(GeminiChatClient.class);

    private final GeminiChatProperties properties;
    private final RestTemplate restTemplate;
    private final RestTemplate visionRestTemplate;
    private final RestTemplate conversationRestTemplate;
    private final RestTemplate comparisonRestTemplate;

    public GeminiChatClient(GeminiChatProperties properties, RestTemplateBuilder restTemplateBuilder) {
        this.properties = properties;
        this.restTemplate = restTemplateBuilder
            .setConnectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()))
            .setReadTimeout(Duration.ofMillis(properties.getReadTimeoutMs()))
            .build();
        this.visionRestTemplate = restTemplateBuilder
            .setConnectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()))
            .setReadTimeout(Duration.ofMillis(Math.min(properties.getVisionReadTimeoutMs(), 25_000)))
            .build();
        this.conversationRestTemplate = restTemplateBuilder
            .setConnectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()))
            .setReadTimeout(Duration.ofSeconds(12))
            .build();
        this.comparisonRestTemplate = restTemplateBuilder
            .setConnectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()))
            .setReadTimeout(Duration.ofSeconds(15))
            .build();
    }

    public boolean isConfigured() {
        return properties.isEnabled() && hasApiKey();
    }

    private boolean hasApiKey() {
        return properties.getApiKey() != null && !properties.getApiKey().isBlank();
    }

    @SuppressWarnings("unchecked")
    public String generateAnswer(String systemInstruction, String prompt) {
        return generateText(systemInstruction, prompt, false);
    }

    public String generateJson(String systemInstruction, String prompt) {
        return generateText(systemInstruction, prompt, true);
    }

    public String generateSchedulingJson(String systemInstruction, String prompt) {
        return generateComparisonJson(systemInstruction, prompt);
    }

    public String generateComparisonJson(String systemInstruction, String prompt) {
        return generateText(systemInstruction, prompt, true, false, true);
    }

    public String generateConversationAnswer(String systemInstruction, String prompt) {
        return generateText(systemInstruction, prompt, false, true);
    }

    @SuppressWarnings("unchecked")
    private String generateText(String systemInstruction, String prompt, boolean json) {
        return generateText(systemInstruction, prompt, json, false);
    }

    @SuppressWarnings("unchecked")
    private String generateText(String systemInstruction, String prompt, boolean json, boolean conversation) {
        return generateText(systemInstruction, prompt, json, conversation, false);
    }

    @SuppressWarnings("unchecked")
    private String generateText(String systemInstruction, String prompt, boolean json, boolean conversation, boolean comparison) {
        if (!isConfigured()) {
            return null;
        }

        String url = "https://generativelanguage.googleapis.com/v1beta/models/"
            + (comparison ? properties.getComparisonModel() : properties.getModel())
            + ":generateContent";

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("x-goog-api-key", properties.getApiKey());

        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("systemInstruction", Map.of(
            "parts", List.of(Map.of("text", systemInstruction))
        ));
        requestBody.put("contents", List.of(Map.of(
                "role", "user",
                "parts", List.of(Map.of("text", prompt))
        )));
        Map<String, Object> generation = new HashMap<>();
        generation.put("temperature", json ? 0.1 : 0.25);
        generation.put("topP", 0.9);
        generation.put("maxOutputTokens", comparison ? 2048 : json ? 4096 : conversation ? 2048 : 1024);
        if (json) generation.put("responseMimeType", "application/json");
        requestBody.put("generationConfig", generation);
        List<Map<String, String>> safetySettings = new ArrayList<>();
        for (String category : List.of(
            "HARM_CATEGORY_HATE_SPEECH",
            "HARM_CATEGORY_HARASSMENT",
            "HARM_CATEGORY_SEXUALLY_EXPLICIT",
            "HARM_CATEGORY_DANGEROUS_CONTENT"
        )) {
            safetySettings.add(Map.of("category", category, "threshold", "BLOCK_MEDIUM_AND_ABOVE"));
        }
        requestBody.put("safetySettings", safetySettings);

        int maxAttempts = comparison || conversation ? 2 : Math.max(1, properties.getMaxAttempts());
        long started = System.nanoTime();
        for (int attempt = 1; attempt <= maxAttempts; attempt += 1) {
            try {
                RestTemplate client = comparison ? comparisonRestTemplate : conversation ? conversationRestTemplate : restTemplate;
                Map<String, Object> response = client.postForObject(url, new HttpEntity<>(requestBody, headers), Map.class);
                String text = extractText(response);
                if (text == null) {
                    Object candidates = response == null ? null : response.get("candidates");
                    Object finishReason = candidates instanceof List<?> list && !list.isEmpty() && list.get(0) instanceof Map<?, ?> candidate
                        ? candidate.get("finishReason") : "NO_CANDIDATE";
                    LOGGER.warn("Gemini returned no complete text (finishReason={})", finishReason);
                }
                return text;
            } catch (RestClientException exception) {
                boolean transientFailure = exception instanceof org.springframework.web.client.HttpServerErrorException
                    || exception instanceof org.springframework.web.client.HttpClientErrorException.TooManyRequests;
                // Only retry immediate provider failures. Retrying a read timeout doubles the wait
                // even though every caller already has a validated, deterministic fallback.
                boolean quickFailure = (System.nanoTime() - started) < 2_000_000_000L;
                boolean conversationRetry = transientFailure && quickFailure;
                boolean comparisonRetry = transientFailure && quickFailure;
                if (attempt >= maxAttempts || (comparison && !comparisonRetry) || (conversation && !conversationRetry)) {
                    String cause = exception.getMostSpecificCause().getClass().getSimpleName();
                    String status = exception instanceof org.springframework.web.client.HttpStatusCodeException http ? String.valueOf(http.getStatusCode().value()) : "NETWORK";
                    LOGGER.warn("Gemini {} request failed after {} attempt(s) (status={}, cause={}); using fallback.", comparison ? "comparison" : "text", attempt, status, cause);
                    return null;
                }
                LOGGER.warn("Gemini {} request attempt {}/{} failed; retrying.", comparison ? "comparison" : "text", attempt, maxAttempts);
                if (!conversation && !comparison) sleepBeforeRetry();
            }
        }
        return null;
    }

    public String generateWithMedia(String systemInstruction, String prompt, List<MultipartFile> files) {
        if (!properties.isVisionEnabled() || files == null || files.isEmpty()) return null;
        String relayUrl = properties.getVisionRelayUrl();
        boolean useRelay = StringUtils.hasText(relayUrl);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        String url;
        if (useRelay) {
            if (!StringUtils.hasText(properties.getVisionRelayToken())) return null;
            url = relayUrl;
            headers.set("x-motionx-vision-token", properties.getVisionRelayToken());
        } else {
            if (!hasApiKey()) return null;
            url = "https://generativelanguage.googleapis.com/v1beta/models/" + properties.getVisionModel() + ":generateContent";
            headers.set("x-goog-api-key", properties.getApiKey());
        }
        List<Map<String, Object>> parts = new ArrayList<>();
        parts.add(Map.of("text", prompt));
        try {
            for (MultipartFile file : files.stream().limit(4).toList()) {
                String mime = file.getContentType() == null ? "application/octet-stream" : file.getContentType();
                parts.add(Map.of("inlineData", Map.of("mimeType", mime, "data", Base64.getEncoder().encodeToString(file.getBytes()))));
            }
        } catch (java.io.IOException exception) {
            LOGGER.warn("Could not read marketplace media for AI analysis", exception);
            return null;
        }
        Map<String, Object> body = new HashMap<>();
        body.put("systemInstruction", Map.of("parts", List.of(Map.of("text", systemInstruction))));
        body.put("contents", List.of(Map.of("role", "user", "parts", parts)));
        body.put("generationConfig", Map.of("temperature", 0.1, "topP", 0.8, "maxOutputTokens", 2048, "responseMimeType", "application/json"));
        long started = System.nanoTime();
        // A second model is useful for an immediate provider failure, but not after a slow timeout.
        for (int attempt = 1; attempt <= 2; attempt++) {
            try {
                return extractText(visionRestTemplate.postForObject(url, new HttpEntity<>(body, headers), Map.class));
            } catch (RestClientException exception) {
                boolean retryable = (exception instanceof org.springframework.web.client.HttpServerErrorException
                    || exception instanceof org.springframework.web.client.HttpClientErrorException.TooManyRequests)
                    && (System.nanoTime() - started) < 2_000_000_000L;
                if (!retryable || attempt == 2) {
                    LOGGER.warn("Gemini vision failed after {} attempt(s) ({}); using fallback", attempt, exception.getClass().getSimpleName());
                    return null;
                }
                String fallbackModel = properties.getVisionFallbackModel();
                if (!useRelay && StringUtils.hasText(fallbackModel)) {
                    url = "https://generativelanguage.googleapis.com/v1beta/models/" + fallbackModel + ":generateContent";
                }
                LOGGER.warn("Gemini vision temporarily unavailable; retrying with configured fallback model");
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    static String extractText(Map<String, Object> response) {
        if (response == null) {
            return null;
        }
        List<Map<String, Object>> candidates = (List<Map<String, Object>>) response.get("candidates");
        if (candidates == null || candidates.isEmpty()) {
            return null;
        }
        Object finishReason = candidates.get(0).get("finishReason");
        if (finishReason != null && !"STOP".equals(finishReason)) return null;
        Map<String, Object> content = (Map<String, Object>) candidates.get(0).get("content");
        if (content == null) {
            return null;
        }
        List<Map<String, Object>> parts = (List<Map<String, Object>>) content.get("parts");
        if (parts == null || parts.isEmpty()) {
            return null;
        }
        String text = parts.stream().filter(part -> !Boolean.TRUE.equals(part.get("thought")))
            .map(part -> part.get("text")).filter(String.class::isInstance).map(String.class::cast)
            .collect(java.util.stream.Collectors.joining("\n")).trim();
        return text.isBlank() ? null : text;
    }

    private void sleepBeforeRetry() {
        long retryDelayMs = Math.max(0, properties.getRetryDelayMs());
        if (retryDelayMs == 0) {
            return;
        }
        try {
            Thread.sleep(retryDelayMs);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }
}
