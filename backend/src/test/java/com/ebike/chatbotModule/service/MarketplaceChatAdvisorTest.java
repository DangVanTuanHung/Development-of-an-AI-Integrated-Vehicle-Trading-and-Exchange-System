package com.ebike.chatbotModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import com.ebike.chatbotModule.dto.response.ChatbotResponse;
import com.ebike.marketplaceModule.dto.ListingResponse;
import com.ebike.marketplaceModule.service.MarketplaceListingService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class MarketplaceChatAdvisorTest {
    private final MarketplaceListingService listings = mock(MarketplaceListingService.class);
    private final ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
    private MarketplaceChatAdvisor advisor;
    private ListingResponse bike20, bike30, car700, car1200;
    private static final String SESSION = "customer-a";

    @BeforeEach void setup() {
        advisor = new MarketplaceChatAdvisor(listings);
        bike20 = listing(1, "VinFast Evo200", 20_000_000, 3, "Hà Nội", 150);
        bike30 = listing(2, "VinFast Feliz S", 30_000_000, 3, "TP. Hồ Chí Minh", 180);
        car700 = listing(3, "Toyota Corolla Cross", 700_000_000, 1, "Hà Nội", null);
        car1200 = listing(4, "Kia Carnival", 1_200_000_000, 1, "Đà Nẵng", null);
        when(listings.publicListings()).thenReturn(List.of(bike20, bike30, car700, car1200));
        when(listings.categories()).thenReturn(List.of(
            Map.of("id", 1L, "name", "Ô tô"), Map.of("id", 3L, "name", "Xe điện")));
    }
    private ListingResponse listing(long id, String title, long price, long category, String province, Integer range) {
        Map<String, Object> data = new HashMap<>();
        data.put("id", id); data.put("publicId", new UUID(0, id).toString());
        data.put("title", title); data.put("sellerName", "Người bán");
        data.put("price", price); data.put("categoryId", category); data.put("province", province);
        data.put("rangeKm", range); data.put("status", "PUBLISHED");
        data.put("fuelType", category == 3 ? "ELECTRIC" : "GASOLINE");
        return mapper.convertValue(data, ListingResponse.class);
    }
    private ChatbotResponse ask(String message) { return advisor.answer(new ChatbotAskRequest(message, null, SESSION)); }
    private ChatbotAskRequest onPage(String message, ListingResponse listing) {
        return new ChatbotAskRequest(message, null, SESSION, "vehicle-detail", listing.publicId().toString(), null, null);
    }
    @ParameterizedTest
    @CsvSource({
        "duoi 30 trieu,29999999,true", "duoi 30 trieu,30000000,false",
        "toi da 30 trieu,30000000,true", "tren 30 trieu,30000000,false",
        "tren 30 trieu,1200000000,true", "tu 500 den 800 trieu,499999999,false",
        "tu 500 den 800 trieu,800000000,true", "20-30 trieu,25000000,true",
        "tu 800 trieu den 1.2 ty,900000000,true", "duoi 1.5 ty,1400000000,true",
        "25tr,26000000,false"
    })
    void respectsBudgetBounds(String query, String price, boolean expected) {
        assertEquals(expected, MarketplaceChatAdvisor.budget(query).matches(new BigDecimal(price)));
    }
    @Test void recommendationsUsePublicListingsAndCorrectLinks() {
        var response = ask("Tìm xe điện dưới 30 triệu");
        assertEquals("marketplace_recommendation", response.matchedIntent());
        assertEquals(List.of(1L), response.recommendations().stream().map(r -> r.id()).toList());
        assertEquals("/listing/" + bike20.publicId(), response.recommendations().get(0).detailUrl());
        assertTrue(response.answer().contains("giá chào bán"));
        assertTrue(response.answer().contains("Vì sao gợi ý"));
        assertTrue(response.recommendations().get(0).reason().contains("nằm trong ngân sách"));
    }
    @Test void alternativesClearlyDiscloseBudgetMismatch() {
        var response = ask("Tìm ô tô dưới 100 triệu");
        assertEquals("marketplace_alternatives", response.matchedIntent());
        assertEquals(List.of(3L, 4L), response.recommendations().stream().map(r -> r.id()).toList());
        assertTrue(response.answer().contains("vượt mức ngân sách 600.000.000 VND"));
        assertTrue(response.answer().contains("khác yêu cầu ban đầu"));
    }
    @Test void alternativesKeepOriginalBudgetForFollowup() {
        ask("Tìm xe điện dưới 10 triệu");
        var response = ask("Tìm xe tại Hà Nội");
        assertEquals("marketplace_alternatives", response.matchedIntent());
        assertTrue(response.answer().contains("10.000.000 VND"));
        assertEquals(1L, response.recommendations().get(0).id());
    }
    @Test void alternativesCanBeSelectedAndAreRefreshed() {
        ask("Tìm xe điện dưới 10 triệu");
        assertEquals(1L, ask("Xe thứ nhất giá bao nhiêu?").recommendations().get(0).id());
        when(listings.publicListings()).thenReturn(List.of());
        assertTrue(ask("Xe thứ nhất còn không?").recommendations().isEmpty());
    }
    @Test void alternativesDiscloseMissingRange() {
        var response = ask("Tìm xe điện đi làm 200 km mỗi ngày");
        assertEquals("marketplace_alternatives", response.matchedIntent());
        assertTrue(response.answer().contains("thấp hơn nhu cầu"));
    }

    @Test void supportsBillionsAndUnaccentedVietnamese() {
        assertEquals(List.of(4L), ask("tim oto tren 1 ty").recommendations().stream().map(r -> r.id()).toList());
    }
    @Test void currentPageAnswersActualPriceWithoutAnotherSurvey() {
        var response = advisor.answer(onPage("Xe này giá bao nhiêu?", car700));
        assertEquals("marketplace_detail", response.matchedIntent());
        assertEquals(3L, response.recommendations().get(0).id());
        assertTrue(response.answer().contains("700.000.000 VND"));
    }
    @Test void explicitNameOverridesCurrentPage() {
        var response = advisor.answer(onPage("VinFast Evo200 giá bao nhiêu?", car700));
        assertEquals(1L, response.recommendations().get(0).id());
    }
    @Test void exchangeQuestionOnPageDoesNotSwitchVehicles() {
        var response = advisor.answer(onPage("Xe có hỗ trợ trao đổi không?", car700));
        assertEquals("marketplace_detail", response.matchedIntent());
        assertEquals(3L, response.recommendations().get(0).id());
        assertTrue(response.answer().contains("chưa ghi nhận hỗ trợ trao đổi"));
    }
    @Test void comparisonUsesRememberedListingsAndFreshPrices() {
        ask("Tìm xe điện tối đa 30 triệu");
        bike20 = listing(1, "VinFast Evo200", 19_000_000, 3, "Hà Nội", 150);
        when(listings.publicListings()).thenReturn(List.of(bike20, bike30, car700));
        var response = ask("So sánh các xe này");
        assertEquals("marketplace_comparison", response.matchedIntent());
        assertEquals(2, response.recommendations().size());
        assertTrue(response.answer().contains("19.000.000 VND"));
    }
    @Test void cheaperFollowupKeepsVehicleCategory() {
        ask("Tìm ô tô tối đa 1.5 tỷ");
        var response = ask("Có mẫu nào rẻ hơn không?");
        assertTrue(response.recommendations().isEmpty());
    }
    @Test void noSharedContextForMissingOrDifferentChatId() {
        advisor.answer(new ChatbotAskRequest("Tìm xe điện dưới 30 triệu", null, null));
        assertTrue(advisor.answer(new ChatbotAskRequest("Xe đó giá bao nhiêu?", null, null)).recommendations().isEmpty());
        ask("Tìm xe điện dưới 30 triệu");
        assertTrue(advisor.answer(new ChatbotAskRequest("Xe đó giá bao nhiêu?", null, "other-customer")).recommendations().isEmpty());
    }
    @Test void removedListingsAreNotReusedFromConversation() {
        ask("Tìm xe điện dưới 30 triệu");
        when(listings.publicListings()).thenReturn(List.of(car700));
        assertTrue(ask("Xe đó giá bao nhiêu?").recommendations().isEmpty());
        assertEquals("marketplace_unavailable", advisor.answer(onPage("Xe này còn không?", bike20)).matchedIntent());
    }
    @Test void privateListingNeverExposedEvenIfRepositoryReturnsIt() {
        Map<String,Object> data = mapper.convertValue(bike20, Map.class);
        data.put("status", "DRAFT");
        when(listings.publicListings()).thenReturn(List.of(mapper.convertValue(data, ListingResponse.class)));
        assertTrue(advisor.answer(onPage("Xe này giá bao nhiêu?", bike20)).recommendations().isEmpty());
    }
    @Test void unknownSpecsAreNotInvented() {
        var response = advisor.answer(onPage("Pin xe này sạc mất bao lâu?", bike20));
        assertTrue(response.answer().contains("chưa có thông số"));
        assertFalse(response.answer().contains("8 giờ"));
        assertEquals("marketplace_missing_specs", ask("Xe nào nhanh nhất?").matchedIntent());
    }
    @Test void suspiciousRangeDoesNotWinLongestRangeRanking() {
        var bad = listing(5, "Xe điện lỗi dữ liệu", 25_000_000, 3, "Hà Nội", 360000);
        when(listings.publicListings()).thenReturn(List.of(bad, bike20, bike30));
        assertFalse(ask("Xe điện đi xa nhất").recommendations().stream().anyMatch(r -> r.id() == 5L));
        assertTrue(advisor.answer(onPage("Thông số xe này", bad)).answer().contains("kiểm tra lại"));
    }
    @Test void dailyDistanceRequiresKnownRange() {
        var response = ask("Tư vấn xe đi làm 160 km mỗi ngày ngân sách tối đa 30 triệu");
        assertEquals(List.of(2L), response.recommendations().stream().map(r -> r.id()).toList());
    }
    @Test void locationAndExchangeAreHardFilters() {
        assertEquals(List.of(2L), ask("Tìm xe điện tại TP.HCM tối đa 30 triệu").recommendations().stream().map(r -> r.id()).toList());
        assertTrue(ask("Tìm xe hỗ trợ trao đổi").recommendations().isEmpty());
    }
    @Test void policiesDoNotPromiseStoreTermsForPrivateSeller() {
        var response = advisor.answer(onPage("Có bảo hành và trả góp không?", bike20));
        assertTrue(response.answer().contains("chưa có dữ liệu xác nhận"));
        assertFalse(response.answer().contains("2500000"));
    }
    @Test void unrelatedQuestionDoesNotBecomeVehicleFacts() {
        assertNull(advisor.answer(onPage("Xin chào", bike20)));
    }
    @Test void missingModelAsksForClarificationInsteadOfUnrelatedCars() {
        assertTrue(ask("Xe Unicorn999 giá bao nhiêu?").recommendations().isEmpty());
    }
    @Test void sessionExpires() {
        Clock clock = mock(Clock.class);
        Instant start = Instant.parse("2026-09-25T00:00:00Z");
        when(clock.instant()).thenReturn(start);
        advisor = new MarketplaceChatAdvisor(listings, clock);
        ask("Tìm xe điện dưới 30 triệu");
        when(clock.instant()).thenReturn(start.plus(Duration.ofMinutes(31)));
        assertTrue(ask("Xe đó giá bao nhiêu?").recommendations().isEmpty());
    }

    @Test void matchesModelInsteadOfEveryVehicleOfSameBrand() {
        var response = ask("VinFast Feliz S giá bao nhiêu?");
        assertEquals(List.of(2L), response.recommendations().stream().map(r -> r.id()).toList());
        assertEquals(List.of(1L), ask("VinFast Evo200").recommendations().stream().map(r -> r.id()).toList());
    }
    @Test void comparesExplicitNamesOfDifferentLengths() {
        var response = ask("So sánh VinFast Evo200 và Toyota Corolla Cross");
        assertEquals(Set.of(1L, 3L), new HashSet<>(response.recommendations().stream().map(r -> r.id()).toList()));
    }
    @Test void unknownLocationNeverSilentlyIgnored() {
        var answer = ask("Tìm xe ở Hải Phòng dưới 30 triệu");
        assertEquals("marketplace_alternatives", answer.matchedIntent());
        assertTrue(answer.answer().contains("khác khu vực"));
        assertTrue(answer.answer().contains("Hải Phòng") || answer.answer().contains("hai phong"));
    }
    @Test void cheaperOnCarPageDoesNotSuggestMotorbikes() {
        var response = advisor.answer(onPage("Có xe nào rẻ hơn không?", car1200));
        assertEquals(List.of(3L), response.recommendations().stream().map(r -> r.id()).toList());
    }

    @Test void accentedCarTypeIsNotMistakenForLocation() {
        var response = ask("Tìm ô tô từ 500 đến 800 triệu");
        assertEquals(List.of(3L), response.recommendations().stream().map(r -> r.id()).toList());
        assertEquals(List.of(3L, 4L), ask("Tìm ô tô dưới 2 tỷ").recommendations().stream().map(r -> r.id()).toList());
    }

    @ParameterizedTest
    @CsvSource({
        "không quá 30tr5,30500000,true", "dưới 30tr5,30500000,false",
        "tối đa 500.000.000đ,500000000,true", "ngân sách 500000000 VND,500000001,false",
        "ngân sách 500000000,500000000,true", "dưới 1ty2,1200000000,false",
        "từ 1 tỷ 200 triệu,1200000000,true", "không dưới 30 triệu,29999999,false",
        "không quá 30 triệu,30000000,true", "dưới 1.200 triệu,1199999999,true",
        "20 đến 30 củ,25000000,true", "dưới 500k,500000,false"
    })
    void understandsCommonMoneyFormats(String query, String price, boolean expected) {
        assertEquals(expected, MarketplaceChatAdvisor.budget(query).matches(new BigDecimal(price)));
    }

    @Test void invalidAndAmbiguousBudgetAsksBeforeSearching() {
        assertEquals("marketplace_budget_clarify", ask("Tìm xe từ 50 đến 20 triệu").matchedIntent());
        assertEquals("marketplace_budget_clarify", ask("Tìm xe dưới 20").matchedIntent());
    }

    @Test void ordinalFollowupKeepsTheOriginalListOrder() {
        ask("Tìm xe điện tối đa 30 triệu");
        assertEquals(List.of(2L), ask("Chiếc thứ hai giá bao nhiêu?").recommendations().stream().map(r -> r.id()).toList());
        assertEquals(List.of(1L), ask("Xe đầu tiên còn không?").recommendations().stream().map(r -> r.id()).toList());
        assertEquals(List.of(2L), ask("Xe thứ 2 ở đâu?").recommendations().stream().map(r -> r.id()).toList());
    }

    @Test void removedOrdinalIsNotSilentlyReplacedByAnotherVehicle() {
        ask("Tìm xe điện tối đa 30 triệu");
        when(listings.publicListings()).thenReturn(List.of(bike30, car700));
        assertEquals("marketplace_missing_context", ask("Xe đầu tiên còn không?").matchedIntent());
    }

    @Test void canRemoveExchangeRequirementInFollowup() {
        assertTrue(ask("Tìm xe hỗ trợ trao đổi").recommendations().isEmpty());
        assertFalse(ask("Chỉ mua xe điện tối đa 30 triệu, không trao đổi").recommendations().isEmpty());
    }

    @Test void categoryOnlyReplyRefinesPreviousBudget() {
        ask("Ngân sách tối đa 30 triệu");
        assertEquals(List.of(1L, 2L), ask("Xe điện").recommendations().stream().map(r -> r.id()).toList());
    }

    @Test void missingBrandOffersRealSimilarVehiclesWithPositiveWording() {
        var answer = ask("Tôi muốn mua ô tô BMW X1 dưới 800 triệu");
        assertEquals("marketplace_alternatives", answer.matchedIntent());
        assertFalse(answer.recommendations().isEmpty());
        assertTrue(answer.recommendations().stream().allMatch(r -> r.id() == 3 || r.id() == 4));
        assertTrue(answer.answer().contains("cân nhắc"));
        assertFalse(answer.answer().contains("không biết"));
        assertFalse(answer.recommendations().stream().anyMatch(r -> r.name().contains("BMW")));
    }
    @Test void surveyPreservesTypeBudgetProvinceAndDailyDistance() {
        var answer = ask("Đổi nhu cầu. Tư vấn mua xe theo biểu mẫu; Loại xe: Xe điện; Ngân sách: tối đa 30 triệu; Khu vực: Hà Nội; Di chuyển 30 km mỗi ngày; Ưu tiên: Phù hợp ngân sách");
        assertEquals(List.of(1L), answer.recommendations().stream().map(r -> r.id()).toList());
    }

    @Test void formAppliesFuelAndPriorityButNewDirectAdviceDoesNotReuseItsFilters() {
        var scooter = withTransmission(listing(7, "Honda Vision", 24_500_000, 7, "Hà Nội", null), "CVT");
        var manual = withTransmission(listing(8, "Honda Wave", 17_000_000, 7, "Hải Phòng", null), "MANUAL");
        when(listings.categories()).thenReturn(List.of(Map.of("id", 3L, "name", "Xe máy"), Map.of("id", 7L, "name", "Xe máy")));
        when(listings.publicListings()).thenReturn(List.of(bike20, manual, scooter));
        var form = ask("Đổi nhu cầu. Tư vấn mua xe theo biểu mẫu; Loại xe: Xe máy; Ngân sách: từ 20 đến 30 triệu; "
            + "Mục đích: Đi làm hằng ngày; Khu vực: Hà Nội; Di chuyển 30 km mỗi ngày; "
            + "Ưu tiên: Gọn nhẹ, dễ di chuyển; Mong muốn bổ sung: xe xăng");
        assertEquals(List.of(7L), form.recommendations().stream().map(r -> r.id()).toList());
        assertTrue(form.answer().contains("Theo biểu mẫu"));
        assertTrue(form.answer().contains("chạy xăng"));
        assertTrue(form.answer().contains("ưu tiên dễ điều khiển"));
        assertTrue(form.answer().contains("30 km/ngày"));

        var direct = ask("Tôi muốn tư vấn xe đi làm giá rẻ hợp lý");
        assertEquals(List.of(8L, 1L, 7L), direct.recommendations().stream().map(r -> r.id()).toList());
        assertFalse(direct.answer().contains("từ 20.000.000 VND"));
        assertFalse(direct.answer().contains("quãng đường khoảng 30 km/ngày"));
        assertTrue(direct.answer().contains("chi tối đa bao nhiêu"));

        var refinement = ask("Ngân sách dưới 19 triệu");
        assertEquals(List.of(8L), refinement.recommendations().stream().map(r -> r.id()).toList());
        assertEquals(8L, ask("Xe đầu tiên giá bao nhiêu?").recommendations().get(0).id());
    }

    @Test void selectedFormPriorityChangesOrderUsingKnownVehicleData() {
        var automatic = withTransmission(listing(7, "Honda Vision", 24_500_000, 7, "Hà Nội", null), "CVT");
        var manual = withTransmission(listing(8, "Honda Wave", 17_000_000, 7, "Hà Nội", null), "MANUAL");
        when(listings.categories()).thenReturn(List.of(Map.of("id", 7L, "name", "Xe máy")));
        when(listings.publicListings()).thenReturn(List.of(manual, automatic));
        String form = "Đổi nhu cầu. Tư vấn mua xe theo biểu mẫu; Loại xe: Xe máy; Ngân sách: tối đa 30 triệu; Ưu tiên: ";
        assertEquals(List.of(7L, 8L), ask(form + "Gọn nhẹ, dễ di chuyển").recommendations().stream().map(r -> r.id()).toList());
        assertEquals(List.of(8L, 7L), ask(form + "Phù hợp ngân sách").recommendations().stream().map(r -> r.id()).toList());
    }

    @Test void generalRequestOnVehiclePageDoesNotEchoTheOpenListing() {
        var answer = advisor.answer(onPage("Tôi muốn được hỗ trợ về xe", car700));
        assertEquals("marketplace_clarify", answer.matchedIntent());
        assertTrue(answer.recommendations().isEmpty());
    }

    @Test void surveyConventionalBicycleDoesNotSilentlyIncludeElectricBicycle() {
        var bicycle = listing(8, "Xe đạp Giant Escape", 5_000_000, 8, "Hà Nội", null);
        var electricBicycle = listing(9, "Xe đạp điện Giant", 6_000_000, 9, "Hà Nội", 50);
        when(listings.publicListings()).thenReturn(List.of(bicycle, electricBicycle));
        when(listings.categories()).thenReturn(List.of(Map.of("id",8L,"name","Xe đạp"),Map.of("id",9L,"name","Xe đạp điện")));
        var answer = ask("Đổi nhu cầu. Tư vấn mua xe theo biểu mẫu; Loại xe: Xe đạp; Ngân sách: tối đa 30 triệu");
        assertEquals(List.of(8L), answer.recommendations().stream().map(r -> r.id()).toList());
    }
    @Test void unknownModelOfExistingBrandUsesAlternativesInsteadOfClaimingAnotherModelMatches() {
        var answer = ask("Xe máy điện VinFast Evo999 giá bao nhiêu?");
        assertEquals("marketplace_alternatives", answer.matchedIntent());
        assertFalse(answer.recommendations().isEmpty());
        assertTrue(answer.answer().contains("cân nhắc"));
    }

    @Test void surveyProvinceIsNeverMisreadAsPartOfAVehicleName() {
        var city = listing(7, "Honda City bản L nội thất gọn gàng", 22_000_000, 1, "Hải Phòng", null);
        when(listings.publicListings()).thenReturn(List.of(bike20, bike30, city));
        var answer = ask("Đổi nhu cầu. Tư vấn mua xe theo biểu mẫu; Loại xe: Xe điện; Ngân sách: từ 20 đến 30 triệu; Mục đích: Đi làm hằng ngày; Khu vực: Hà Nội; Di chuyển 30 km mỗi ngày; Ưu tiên: Phù hợp ngân sách");
        assertEquals(List.of(1L), answer.recommendations().stream().map(r -> r.id()).toList());
    }
    @Test void heavyCargoIgnoresPreviousMotorbikesAndMatchesDeclaredTruckPayload() {
        var truck = truck(10, "Isuzu QKR thùng kín", "Tải trọng hàng hóa: 1,5 tấn. Đăng kiểm còn hạn.");
        var small = truck(11, "Xe tải nhẹ", "Tải trọng cho phép: 850 kg.");
        when(listings.publicListings()).thenReturn(List.of(bike20, bike30, truck, small));
        ask("Tìm xe điện dưới 30 triệu");
        var answer = ask("Tôi cần tìm xe để chở hàng nặng tầm 1000kg");
        assertEquals("marketplace_cargo_recommendation", answer.matchedIntent());
        assertEquals(List.of(10L), answer.recommendations().stream().map(r -> r.id()).toList());
        assertTrue(answer.answer().contains("1.000 kg"));
        assertTrue(answer.recommendations().get(0).reason().contains("1.500 kg"));
        var followup = ask("Vì sao bạn gợi ý xe này?");
        assertEquals("marketplace_explanation", followup.matchedIntent());
        assertTrue(followup.answer().contains("1.000 kg"));
        assertEquals("marketplace_cargo_recommendation", ask("Tìm xe tải chở hàng").matchedIntent());
    }

    @Test void truckWithoutPayloadIsAConditionalOptionAndGrossWeightDoesNotCount() {
        var truck = truck(10, "Isuzu QKR thùng kín", "Khối lượng toàn bộ 2.500 kg, chưa cập nhật tải trọng.");
        var small = truck(11, "Xe tải nhỏ", "Tải trọng: 800 kg.");
        when(listings.publicListings()).thenReturn(List.of(truck, small, bike20));
        var answer = ask("Tìm xe tải chở khoảng 1.000 kg, ngân sách tối đa 400 triệu");
        assertEquals("marketplace_cargo_alternatives", answer.matchedIntent());
        assertEquals(List.of(10L), answer.recommendations().stream().map(r -> r.id()).toList());
        assertTrue(answer.recommendations().get(0).reason().contains("cần xác nhận"));
        assertTrue(answer.recommendations().get(0).reason().contains("vượt mức ngân sách"));
    }

    @Test void noTruckInventoryDoesNotSuggestUnrelatedVehicles() {
        var answer = ask("Tìm xe chở hàng nặng 1 tấn");
        assertEquals("marketplace_cargo_no_matches", answer.matchedIntent());
        assertTrue(answer.recommendations().isEmpty());
        assertTrue(answer.answer().contains("1.000 kg"));
    }

    @Test void electricRecommendationsExplainDailyDistanceAndKeepTimeAndBudgetGrounded() {
        var answer = ask("Tìm xe điện đi làm 20 km mỗi ngày dưới 30 triệu");
        assertEquals(List.of(1L), answer.recommendations().stream().map(r -> r.id()).toList());
        assertTrue(answer.answer().contains("150 km"));
        assertTrue(answer.answer().contains("20 km/ngày"));
        assertTrue(answer.recommendations().get(0).reason().contains("nằm trong ngân sách"));
    }

    @Test void commuteDefaultsToMotorcyclesAndExplainsTheRouteAndBudget() {
        when(listings.categories()).thenReturn(List.of(Map.of("id", 3L, "name", "Xe máy điện"),
            Map.of("id", 7L, "name", "Xe máy"), Map.of("id", 8L, "name", "Xe đạp")));
        var lowPrice = listing(5, "Yamaha Exciter 150", 300_000, 7, "Hà Nội", null);
        var bicycle = listing(6, "Xe đạp 30 tốc độ", 3_200_000, 8, "Hà Nội", null);
        var scooter = withTransmission(listing(7, "Honda Vision", 22_000_000, 7, "Hà Nội", null), "CVT");
        var manual = withTransmission(listing(8, "Honda Wave", 16_000_000, 7, "Hà Nội", null), "MANUAL");
        when(listings.publicListings()).thenReturn(List.of(lowPrice, bicycle, scooter, bike20, manual, bike30));

        var answer = ask("Tư vấn xe đi làm 30 km mỗi ngày, ngân sách dưới 30 triệu");
        assertEquals("marketplace_commute_recommendation", answer.matchedIntent());
        assertEquals(List.of(1L, 7L, 8L), answer.recommendations().stream().map(r -> r.id()).toList());
        assertTrue(answer.recommendations().get(0).reason().contains("chỗ sạc"));
        assertTrue(answer.recommendations().get(1).reason().contains("hộp số CVT"));
        assertTrue(answer.recommendations().get(1).reason().contains("30 km/ngày"));
        assertTrue(answer.recommendations().get(2).reason().contains("quen sang số"));
        assertTrue(answer.recommendations().stream().allMatch(r -> r.reason().contains("nằm trong ngân sách")));
        assertFalse(answer.answer().contains("Xe đạp"));

        var followup = ask("Ngân sách dưới 21 triệu");
        assertEquals("marketplace_commute_recommendation", followup.matchedIntent());
        assertFalse(followup.recommendations().stream().anyMatch(r -> r.id() == 6L));
        assertTrue(followup.answer().contains("30 km/ngày"));
    }

    @Test void commuteKeepsTheRequestedTypeAndDoesNotSubstituteBicyclesByDefault() {
        when(listings.categories()).thenReturn(List.of(Map.of("id", 8L, "name", "Xe đạp")));
        var bicycle = listing(6, "Xe đạp Trinx", 3_200_000, 8, "Hà Nội", null);
        when(listings.publicListings()).thenReturn(List.of(bicycle));
        var generic = ask("Tư vấn xe đi làm dưới 30 triệu");
        assertEquals("marketplace_commute_no_matches", generic.matchedIntent());
        assertTrue(generic.recommendations().isEmpty());

        var explicit = ask("Đổi nhu cầu, tìm xe đạp đi làm dưới 5 triệu");
        assertEquals(List.of(6L), explicit.recommendations().stream().map(r -> r.id()).toList());
    }

    private ListingResponse withTransmission(ListingResponse item, String transmission) {
        var data = mapper.convertValue(item, new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
        data.put("transmission", transmission);
        return mapper.convertValue(data, ListingResponse.class);
    }

    private ListingResponse truck(long id, String title, String description) {
        when(listings.categories()).thenReturn(List.of(Map.of("id", 3L, "name", "Xe điện"),
            Map.of("id", 7L, "name", "Xe tải, xe ben")));
        var data = mapper.convertValue(listing(id, title, 465_000_000, 7, "Hà Nội", null),
            new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
        data.put("description", description);
        return mapper.convertValue(data, ListingResponse.class);
    }

    @Test void bareMissingBrandStillSearchesLiveInventory() {
        var answer = ask("BMW X1");
        assertNotNull(answer);
        assertEquals("marketplace_alternatives", answer.matchedIntent());
        assertFalse(answer.recommendations().isEmpty());
    }
}
