package com.ebike.chatbotModule.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.ai.gemini")
public class GeminiChatProperties {

    private String apiKey;
    private String model = "gemini-3.6-flash";
    private String comparisonModel = "gemini-3.1-flash-lite";
    private String visionModel;
    private String visionFallbackModel = "gemini-3.1-flash-lite";
    private Boolean visionEnabled;
    private String visionRelayUrl;
    private String visionRelayToken;
    private boolean enabled = true;
    private int connectTimeoutMs = 10000;
    private int readTimeoutMs = 60000;
    private int visionReadTimeoutMs = 45000;
    private int maxAttempts = 3;
    private long retryDelayMs = 3000;

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public String getModel() {
        return model;
    }

    public void setModel(String model) {
        this.model = model;
    }

    public String getComparisonModel() { return comparisonModel; }
    public void setComparisonModel(String value) { comparisonModel = value; }

    public String getVisionModel() { return visionModel == null || visionModel.isBlank() ? model : visionModel; }
    public void setVisionModel(String value) { visionModel = value; }

    public boolean isVisionEnabled() { return visionEnabled == null ? enabled : visionEnabled; }
    public void setVisionEnabled(boolean value) { visionEnabled = value; }

    public String getVisionRelayUrl() { return visionRelayUrl; }
    public void setVisionRelayUrl(String value) { visionRelayUrl = value; }

    public String getVisionRelayToken() { return visionRelayToken; }
    public void setVisionRelayToken(String value) { visionRelayToken = value; }

    public String getVisionFallbackModel() { return visionFallbackModel; }
    public void setVisionFallbackModel(String value) { visionFallbackModel = value; }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public int getConnectTimeoutMs() {
        return connectTimeoutMs;
    }

    public void setConnectTimeoutMs(int connectTimeoutMs) {
        this.connectTimeoutMs = connectTimeoutMs;
    }

    public int getReadTimeoutMs() {
        return readTimeoutMs;
    }

    public void setReadTimeoutMs(int readTimeoutMs) {
        this.readTimeoutMs = readTimeoutMs;
    }

    public int getVisionReadTimeoutMs() {
        return visionReadTimeoutMs;
    }

    public void setVisionReadTimeoutMs(int visionReadTimeoutMs) {
        this.visionReadTimeoutMs = visionReadTimeoutMs;
    }

    public int getMaxAttempts() {
        return maxAttempts;
    }

    public void setMaxAttempts(int maxAttempts) {
        this.maxAttempts = maxAttempts;
    }

    public long getRetryDelayMs() {
        return retryDelayMs;
    }

    public void setRetryDelayMs(long retryDelayMs) {
        this.retryDelayMs = retryDelayMs;
    }
}
