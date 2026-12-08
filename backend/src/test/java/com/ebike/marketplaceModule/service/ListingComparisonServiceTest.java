package com.ebike.marketplaceModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.ebike.chatbotModule.service.GeminiChatClient;
import com.ebike.marketplaceModule.controller.ListingComparisonController;
import com.ebike.marketplaceModule.dto.ListingComparisonRequest;
import com.ebike.marketplaceModule.dto.ListingComparisonRequest.Priority;
import com.ebike.marketplaceModule.dto.ListingResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ListingComparisonServiceTest {
    private final MarketplaceListingService listings = mock(MarketplaceListingService.class);
    private final ListingValuationService valuations = mock(ListingValuationService.class);
    private final GeminiChatClient gemini = mock(GeminiChatClient.class);
    private final ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
    private final ListingComparisonService service = new ListingComparisonService(listings, valuations, gemini, mapper);
    private final UUID a = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private final UUID b = UUID.fromString("10000000-0000-0000-0000-000000000002");
    private final UUID c = UUID.fromString("10000000-0000-0000-0000-000000000003");

    private ListingResponse listing(UUID id, String title, long price, Integer mileage, Integer year) {
        ListingResponse item = mock(ListingResponse.class);
        when(item.publicId()).thenReturn(id); when(item.title()).thenReturn(title);
        when(item.status()).thenReturn("PUBLISHED"); when(item.categoryId()).thenReturn(1L);
        when(item.price()).thenReturn(BigDecimal.valueOf(price)); when(item.mileageKm()).thenReturn(mileage);
        when(item.manufactureYear()).thenReturn(year); when(item.condition()).thenReturn("USED");
        when(item.transmission()).thenReturn("AUTOMATIC"); when(item.fuelType()).thenReturn("GASOLINE");
        when(item.withoutContactDetails()).thenReturn(item);
        when(listings.detail(id)).thenReturn(item);
        when(valuations.estimate(id)).thenReturn(new ListingValuationService.Valuation("INSUFFICIENT_DATA",
            null, null, "LOW", "Chưa đủ dữ liệu", "EXTERNAL_ASKING_PRICES", null, 0, null, List.of()));
        return item;
    }
    private void cars() { listing(a, "Vios", 395000000, 45000, 2021); listing(b, "City", 420000000, 38000, 2021); }
    private ListingComparisonRequest request(BigDecimal budget, Priority priority) {
        return new ListingComparisonRequest(List.of(a,b), budget, "Đi làm trong thành phố", priority);
    }
    private String aiAnswer(UUID recommendation, String reasons) {
        return """
            {"recommendedPublicId":"%s","reasonIds":%s,"assessments":[
              {"publicId":"%s","advantageIds":["l0_price"],"limitationIds":[]},
              {"publicId":"%s","advantageIds":["l1_mileage"],"limitationIds":[]}]}
            """.formatted(recommendation, reasons, a, b);
    }
    @Test void computesExactSignedDifferencesFromDatabaseInRequestOrder() {
        cars();
        var result = service.compare(List.of(a,b));
        assertEquals(List.of(a,b), result.listings().stream().map(ListingResponse::publicId).toList());
        var diff = result.differences().get(0);
        assertEquals(0, new BigDecimal("25000000").compareTo(diff.priceDifference()));
        assertEquals(-7000L, diff.mileageDifference()); assertEquals(0, diff.yearDifference());
        assertEquals(0, service.compare(List.of(b,a)).differences().get(0).priceDifference().compareTo(new BigDecimal("-25000000")));
        verifyNoInteractions(gemini);
    }
    @Test void comparesThreeListingsWithThreePairs() {
        cars(); listing(c, "Accent", 410000000, 40000, 2022);
        assertEquals(3,service.compare(List.of(a,b,c)).differences().size());
    }
    @Test void rejectsTooFewTooManyDuplicateAndNullIdsBeforeQuerying() {
        for (List<UUID> ids : Arrays.asList(List.<UUID>of(), List.of(a), List.of(a,a),
                List.of(a,b,c,UUID.randomUUID()), Arrays.asList(a,null))) {
            assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class, () -> service.compare(ids)).getStatusCode());
        }
        assertThrows(ResponseStatusException.class, () -> service.compare(null));
        verifyNoInteractions(listings, valuations, gemini);
    }
    @Test void hidesDraftSoldReservedAndSuspendedListingsFromComparison() {
        cars();
        var item = listings.detail(b);
        for (String status : List.of("DRAFT","SOLD","RESERVED","SUSPENDED","REJECTED","PENDING_REVIEW")) {
            when(item.status()).thenReturn(status);
            assertEquals(HttpStatus.NOT_FOUND,assertThrows(ResponseStatusException.class, () -> service.analyze(request(null,Priority.PRICE))).getStatusCode());
        }
        verifyNoInteractions(gemini, valuations);
    }
    @Test void missingAndZeroValuesAreNeverInvented() {
        var first = listing(a,"Vios",0,null,null); listing(b,"City",420000000,0,2021);
        when(first.fuelType()).thenReturn(null); when(first.transmission()).thenReturn(null);
        var result = service.analyze(request(null,Priority.MILEAGE));
        var diff = result.comparison().differences().get(0);
        assertNull(diff.priceDifference()); assertNull(diff.mileageDifference()); assertNull(diff.yearDifference());
        assertNull(result.recommendedPublicId());
        assertTrue(result.assessments().get(0).missingData().containsAll(List.of("Giá bán xác định","Số km đã đi","Nhiên liệu","Hộp số")));
        assertEquals(0, result.comparison().listings().get(1).mileageKm());
    }
    @Test void fallbackChangesRecommendationWithPriorityAndEnforcesBudget() {
        cars();
        assertEquals(a,service.analyze(request(null,Priority.PRICE)).recommendedPublicId());
        assertEquals(b,service.analyze(request(null,Priority.MILEAGE)).recommendedPublicId());
        var limited=service.analyze(request(new BigDecimal("400000000"),Priority.MILEAGE));
        assertEquals(a,limited.recommendedPublicId()); assertFalse(limited.aiUsed());
        assertNull(service.analyze(request(new BigDecimal("300000000"),Priority.PRICE)).recommendedPublicId());
    }
    @Test void equalMetricsAndDifferentCategoriesDoNotForceAWinner() {
        listing(a,"Car A",100,1000,2021); var second=listing(b,"Car B",100,1000,2021);
        assertNull(service.analyze(request(null,Priority.BALANCED)).recommendedPublicId());
        when(second.categoryId()).thenReturn(2L);
        var result=service.analyze(request(null,Priority.PRICE));
        assertNull(result.recommendedPublicId()); assertTrue(result.caveats().stream().anyMatch(s -> s.contains("khác danh mục")));
    }
    @Test void acceptsAIOnlyWithKnownEvidenceAndKeepsAllLimitations() {
        cars(); when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateComparisonJson(anyString(),anyString())).thenReturn(aiAnswer(b,"[\"l1_mileage\",\"l1_transmission\"]"));
        var result=service.analyze(request(null,Priority.BALANCED));
        assertTrue(result.aiUsed()); assertEquals(b,result.recommendedPublicId());
        assertTrue(result.recommendationReasons().stream().anyMatch(s -> s.contains("38.000")));
        assertTrue(result.assessments().get(1).limitations().stream().anyMatch(s -> s.contains("25.000.000")));
        assertTrue(result.assessments().get(0).missingData().stream().anyMatch(s -> s.contains("bảo dưỡng")));
    }
    @Test void rejectsUnknownIdsCrossListingEvidenceAndMalformedProviderOutput() {
        cars(); when(gemini.isConfigured()).thenReturn(true);
        for (String output : List.of(
                aiAnswer(UUID.randomUUID(),"[\"l1_mileage\"]"),
                aiAnswer(b,"[\"l0_price\"]"),
                aiAnswer(b,"[\"invented_fuel_savings\"]"),
                aiAnswer(b,"[]"),
                aiAnswer(b,"[\"l1_mileage\"]").replace(b.toString(),a.toString()),
                "{invalid", "null", "{}")) {
            when(gemini.generateComparisonJson(anyString(),anyString())).thenReturn(output);
            var result=service.analyze(request(null,Priority.PRICE));
            assertFalse(result.aiUsed(),output); assertEquals(a,result.recommendedPublicId());
        }
    }
    @Test void rejectsAIRecommendationAboveBudgetAndProviderFailureFallsBack() {
        cars(); when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateComparisonJson(anyString(),anyString())).thenReturn(aiAnswer(b,"[\"l1_mileage\"]"));
        var result=service.analyze(request(new BigDecimal("400000000"),Priority.PRICE));
        assertFalse(result.aiUsed()); assertEquals(a,result.recommendedPublicId());
        when(gemini.generateComparisonJson(anyString(),anyString())).thenThrow(new RuntimeException("provider unavailable"));
        assertFalse(service.analyze(request(null,Priority.PRICE)).aiUsed());
    }
    @Test void sendsStructuredVehicleDataWithoutSellerContactOrDescriptionToAI() throws Exception {
        cars(); when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateComparisonJson(anyString(),anyString())).thenReturn(aiAnswer(b,"[\"l1_mileage\"]"));
        service.analyze(request(null,Priority.MILEAGE));
        var captured=org.mockito.ArgumentCaptor.forClass(String.class);
        verify(gemini).generateComparisonJson(anyString(),captured.capture());
        var payload=mapper.readTree(captured.getValue());
        var first=payload.get("listings").get(0);
        assertEquals(2021,first.get("manufactureYear").asInt());
        assertEquals(45000,first.get("mileageKm").asInt());
        assertEquals("GASOLINE",first.get("fuelType").asText());
        assertFalse(first.has("sellerPhone")); assertFalse(first.has("description"));
        assertTrue(payload.get("evidence").isArray());
    }
    @Test void rejectsInvalidPayloadsAtControllerBoundary() throws Exception {
        var mvc=MockMvcBuilders.standaloneSetup(new ListingComparisonController(service)).build();
        for (String body : List.of(
            "{\"listingIds\":[\""+a+"\"],\"priority\":\"PRICE\"}",
            "{\"listingIds\":[\""+a+"\",\""+b+"\"],\"budget\":-1}",
            "{\"listingIds\":[\""+a+"\",\""+b+"\"],\"budget\":1.001}",
            "{\"listingIds\":[\""+a+"\",null]}",
            "{\"listingIds\":[\"not-a-uuid\",\""+b+"\"]}",
            "{\"listingIds\":[\""+a+"\",\""+b+"\"],\"priority\":\"UNKNOWN\"}",
            "{\"listingIds\":[\""+a+"\",\""+b+"\"],\"needs\":\""+"x".repeat(1501)+"\"}")) {
            mvc.perform(post("/marketplace/comparisons/analyze").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(listings,gemini);
    }
}
