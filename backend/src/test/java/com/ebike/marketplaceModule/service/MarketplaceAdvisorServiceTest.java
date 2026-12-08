package com.ebike.marketplaceModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import com.ebike.chatbotModule.service.GeminiChatClient;
import com.ebike.marketplaceModule.advisor.AdvisorIntentClassifier;
import com.ebike.marketplaceModule.controller.MarketplaceAdvisorController;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.mock.web.MockMultipartFile;

class MarketplaceAdvisorServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final GeminiChatClient gemini = mock(GeminiChatClient.class);
    private final ObjectMapper mapper = new ObjectMapper();
    private final MarketplaceAdvisorService service = new MarketplaceAdvisorService(jdbc, gemini, mapper, new AdvisorIntentClassifier());
    private static final String FAMILY = "Tôi có 500 triệu, muốn mua xe 5 chỗ đi gia đình, tiết kiệm xăng, đời từ 2022 trở lên. Gợi ý cho tôi";
    private ChatbotAskRequest request(String message, String session) { return new ChatbotAskRequest(message, null, session); }

    @Test void visionReturnsRecognizedListingFieldsUsingCurrentCategoryVocabulary() {
        when(gemini.generateWithMedia(anyString(), anyString(), anyList())).thenReturn("""
            {"categorySlug":"xe-may-dien","brand":"Dat Bike","model":"Weaver","manufactureYear":2024,
             "mileageKm":1200,"exteriorColor":"Đen","fuelType":"ELECTRIC","rangeKm":200}
            """);
        var image = new MockMultipartFile("files", "vehicle.jpg", "image/jpeg", new byte[] { 1, 2, 3 });
        var result = service.analyzeMedia(List.of(image));
        assertEquals(true, result.get("visionAvailable"));
        assertEquals("xe-may-dien", result.get("categorySlug"));
        assertEquals(1200, result.get("mileageKm"));
        assertEquals(200, result.get("rangeKm"));
        var instruction = ArgumentCaptor.forClass(String.class);
        verify(gemini).generateWithMedia(anyString(), instruction.capture(), anyList());
        assertTrue(instruction.getValue().contains("oto-dien"));
        assertTrue(instruction.getValue().contains("xe-dap-dien"));
    }

    @Test void actualWebEndpointUsesGeminiEvenWithoutMatchingListings() throws Exception {
        String answer = "Chưa có tin phù hợp. Có thể tham khảo các dòng sedan và kiểm tra từng phiên bản.";
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn(answer);
        var mvc = MockMvcBuilders.standaloneSetup(new MarketplaceAdvisorController(service)).build();
        mvc.perform(post("/marketplace/advisor/ask").contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsBytes(request(FAMILY, "family"))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.answer").value(answer))
            .andExpect(jsonPath("$.recommendations").isEmpty());
        var prompt = ArgumentCaptor.forClass(String.class);
        verify(gemini).generateConversationAnswer(anyString(), prompt.capture());
        var data = mapper.readTree(prompt.getValue());
        assertEquals(500000000, data.at("/currentNeeds/budgetVnd").asLong());
        assertEquals(5, data.at("/currentNeeds/seats").asInt());
        assertEquals(2022, data.at("/currentNeeds/minYear").asInt());
        assertEquals("đi gia đình", data.at("/currentNeeds/usage").asText());
        assertTrue(data.at("/currentNeeds/prioritizeEconomy").asBoolean());
        assertTrue(data.get("verifiedListings").isEmpty());
    }

    @Test void lowerBudgetKeepsPreviousNeedsAndExcludesManualInDatabase() throws Exception {
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn("Tư vấn theo nhu cầu.");
        service.ask(request(FAMILY, "same"));
        service.ask(request("Tìm cho tôi xe dưới 300 triệu nhưng không lấy xe số sàn.", "same"));
        var prompts = ArgumentCaptor.forClass(String.class);
        verify(gemini, times(2)).generateConversationAnswer(anyString(), prompts.capture());
        var data = mapper.readTree(prompts.getAllValues().get(1));
        assertEquals(300000000, data.at("/currentNeeds/budgetVnd").asLong());
        assertEquals(2022, data.at("/currentNeeds/minYear").asInt());
        assertEquals(5, data.at("/currentNeeds/seats").asInt());
        assertEquals("NOT_MANUAL", data.at("/currentNeeds/transmission").asText());
        assertEquals(FAMILY, data.at("/history/0/user").asText());
        verify(jdbc).queryForList(contains("d.transmission::text in ('AUTOMATIC', 'CVT', 'SINGLE_SPEED')"),
            eq("oto"), eq(new BigDecimal("300000000")), eq(5), eq("GASOLINE"), eq(2022));
    }

    @Test void aiFailureIsExplicitAndDoesNotInventInventory() {
        var response = service.ask(request(FAMILY, "offline"));
        assertTrue(response.answer().contains("AI đang tạm thời không phản hồi"));
        assertTrue(response.answer().contains("2022"));
        assertFalse(response.answer().contains("Bạn ưu tiên đi phố"));
        assertTrue(response.recommendations().isEmpty());
    }

    @Test void sessionsDoNotSharePreviousNeeds() throws Exception {
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn("Tư vấn.");
        service.ask(request(FAMILY, "first"));
        service.ask(request("Tìm xe máy dưới 30 triệu", "second"));
        var prompts = ArgumentCaptor.forClass(String.class);
        verify(gemini, times(2)).generateConversationAnswer(anyString(), prompts.capture());
        var data = mapper.readTree(prompts.getAllValues().get(1));
        assertTrue(data.get("history").isEmpty());
        assertTrue(data.at("/currentNeeds/minYear").isNull());
        assertTrue(data.at("/currentNeeds/seats").isNull());
    }

    @Test void existingListingsStillUseGeminiAndLinkToMarketplace() {
        Map<String, Object> row = new HashMap<>();
        row.put("id", 1L); row.put("public_id", "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
        row.put("title", "Xe thử nghiệm"); row.put("price", new BigDecimal("450000000"));
        row.put("category_name", "Ô tô"); row.put("category_slug", "oto");
        row.put("manufacture_year", 2022); row.put("seats", 5); row.put("fuel_type", "GASOLINE");
        when(jdbc.queryForList(anyString(), any(Object[].class))).thenReturn(List.of(row));
        String detailedAnswer = "Phân tích phù hợp với gia đình. ".repeat(25);
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn(detailedAnswer);
        var response = service.ask(request(FAMILY, "inventory"));
        assertEquals(detailedAnswer.trim(), response.answer());
        assertEquals(1, response.recommendations().size());
        assertEquals("/listing/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", response.recommendations().get(0).detailUrl());
        assertEquals(new BigDecimal("450000000"), response.recommendations().get(0).price());
    }
}
