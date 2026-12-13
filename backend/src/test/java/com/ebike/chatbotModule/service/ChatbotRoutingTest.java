package com.ebike.chatbotModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import com.ebike.chatbotModule.dto.response.ChatbotResponse;
import com.ebike.orderModule.repository.ShowroomRepository;
import com.ebike.productModule.repository.ProductRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.web.server.ResponseStatusException;

class ChatbotRoutingTest {
    private final GeminiChatClient gemini = mock(GeminiChatClient.class);
    private final MarketplaceChatAdvisor marketplace = mock(MarketplaceChatAdvisor.class);
    private final ProductRepository products = mock(ProductRepository.class);
    private final ShowroomRepository showrooms = mock(ShowroomRepository.class);
    private final ChatbotConversationService conversation = new ChatbotConversationService(gemini, new ObjectMapper());
    private final PdfKnowledgeBaseService knowledge = mock(PdfKnowledgeBaseService.class);
    private final ChatbotService service = new ChatbotService(products, showrooms, gemini, knowledge, marketplace, conversation);
    private ChatbotAskRequest request(String message) { return new ChatbotAskRequest(message, null, "route"); }

    @Test void helpDoesNotFallIntoVehicleSearchOrLegacyFaq() {
        assertEquals("help_posting", service.ask(request("Cách đăng tin bán xe?")).matchedIntent());
        assertEquals("greeting", service.ask(request("Chào bạn")).matchedIntent());
        verifyNoInteractions(marketplace, products, showrooms, gemini);
    }
    @ParameterizedTest
    @CsvSource({
        "Phương thức giao dịch của trang web là gì?,deal_workflow,/deals",
        "Website hoạt động như thế nào,site_overview,/viewings",
        "Tôi là người mới bạn hướng dẫn tôi sử dụng trang web với,site_overview,/sell",
        "Mình mới dùng app này muốn biết bắt đầu từ đâu,site_overview,/viewings",
        "Người bán không trả lời tin nhắn tôi thì làm như thế nào,seller_no_reply,/messages",
        "Toi nhan tin ma chu xe chua hoi am,seller_no_reply,/messages",
        "Tôi có gửi lời nhắn rồi mà không thấy phản hồi,seller_no_reply,/messages",
        "Tin nhắn của tôi gửi không được,message_delivery,/messages",
        "Đến ngày hẹn mà không đi được thì muốn đổi lịch hẹn,viewing_change,/viewings",
        "Đề nghị giá tôi gửi đã lâu mà người bán chưa chấp nhận,deal_waiting,/deals",
        "Hướng dẫn mình báo cáo tin giả trên trang web,report,/my-reports",
        "Xe trên MOTIONX có bảo hành không?,seller_warranty,/support",
        "Trang web này vận hành ra sao?,site_overview,/deals",
        "MOTIONX dùng như thế nào?,site_overview,/sell",
        "Toi can biet website hoat dong ra sao,site_overview,/deals",
        "Tìm tin xe ở đâu?,discovery,Trang chủ",
        "AI không nhận diện được ảnh khi đăng tin,listing_recognition,/sell",
        "Đổi số điện thoại ở đâu?,avatar,/profile",
        "Mình đặt cọc bao nhiêu?,payment_methods,/deals",
        "Giao dịch trên MOTIONX gồm những bước nào?,deal_workflow,/deals",
        "Có những hình thức nào để thanh toán?,payment_methods,/deals",
        "Sao đã chuyển tiền mà giao dịch chưa cập nhật?,payment_help,/deals",
        "Làm sao để đặt lịch xem xe với người bán?,viewing,/viewings",
        "Mình có thể chọn được mấy xe để so sánh?,compare,/compare-listings",
        "Trang nào để xem thông báo?,notifications,/notifications",
        "Quy trình trao đổi xe của hai bên như thế nào?,exchange_help,/exchanges",
        "Gửi yêu cầu hỗ trợ ở đâu?,support,/support"
    })
    void siteWorkflowsUseReviewedGuidance(String question, String intent, String path) {
        var response = service.ask(request(question));
        assertEquals("help_" + intent, response.matchedIntent());
        assertTrue(response.answer().contains(path));
        assertTrue(response.sources().isEmpty());
        verifyNoInteractions(marketplace, knowledge, gemini);
    }

    @Test void dealWorkflowExplainsBothPaymentMethods() {
        String answer = service.ask(request("Phuong thuc giao dich cua trang web la gi")).answer();
        for (String detail : List.of("người bán chấp nhận", "Chuyển khoản", "Tiền mặt khi nhận xe", "bàn giao")) {
            assertTrue(answer.contains(detail), detail);
        }
    }

    @Test void overviewFollowUpUsesTheWebsiteContextWithoutTreatingItAsVehicleAdvice() {
        var welcome = service.ask(request("Tôi không biết cách sử dụng trang web này bạn hãy hướng dẫn tôi đi"));
        assertEquals("help_site_overview", welcome.matchedIntent());
        assertEquals("help_site_overview", service.ask(request("Bắt đầu từ đâu?")).matchedIntent());
        assertEquals("out_of_scope", service.ask(new ChatbotAskRequest("Bắt đầu từ đâu?", null, "new-chat")).matchedIntent());
        assertEquals("help_choose_topic", service.ask(request("Hướng dẫn tôi mục này trên website này")).matchedIntent());
        verifyNoInteractions(marketplace, knowledge, gemini);
    }

    @Test void suspiciousListingReportFromVehiclePageDoesNotLookUpOrRecommendVehicles() {
        conversation.seed("route", List.of(new ChatbotConversationService.Turn("user", "Tìm Kia Seltos")));
        var question = new ChatbotAskRequest("Tôi cần hỗ trợ về việc tôi muốn báo cáo về tin nghi xe giả",
            null, "route", "vehicle-detail", "listing-id", null, null);
        var answer = service.ask(question);
        assertEquals("help_report", answer.matchedIntent());
        assertTrue(answer.answer().contains("Gửi báo cáo"));
        assertTrue(answer.answer().contains("/my-reports"));
        assertTrue(answer.recommendations().isEmpty());
        verifyNoInteractions(marketplace, knowledge, gemini);
    }

    @Test void shortBudgetRefinementReachesListingAdvisorWithVehicleContext() {
        conversation.seed("route", List.of(new ChatbotConversationService.Turn("user", "Tư vấn xe máy đi làm")));
        var question = request("Ngân sách dưới 25 triệu");
        var facts = new ChatbotResponse("Gợi ý trong ngân sách", "marketplace_commute_recommendation", List.of());
        when(marketplace.answer(question)).thenReturn(facts);
        assertSame(facts, service.ask(question));
    }

    @Test void generalVehicleKnowledgeGoesToExplanation() {
        when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn("Xe điện dùng động cơ điện.");
        assertEquals("general_ai", service.ask(request("Phanh ABS hoạt động theo nguyên lý gì?")).matchedIntent());
        verifyNoInteractions(marketplace);
    }
    @Test void unusualWebsiteIssueAsksForDetailsWithoutRetrievingSalesDocuments() {
        var answer = service.ask(request("Mục giao dịch báo lỗi em phải xử lý sao?"));
        assertEquals("help_choose_topic", answer.matchedIntent());
        assertTrue(answer.answer().contains("/support"));
        assertTrue(answer.sources().isEmpty());
        verifyNoInteractions(marketplace, knowledge, gemini);
    }

    @Test void noModelDoesNotTurnAPdfExcerptIntoAnAnswer() {
        var doc = new PdfKnowledgeBaseService.KnowledgeSnippet("Bảo hành showroom", 2, "Đoạn nội dung bảo hành tham khảo.");
        when(knowledge.findRelevantContext(anyString())).thenReturn(
            new PdfKnowledgeBaseService.PdfKnowledgeContext("Bảo hành", List.of(doc)));
        var answer = service.ask(request("Phanh ABS hoạt động theo nguyên lý gì?"));
        assertEquals("general_unavailable", answer.matchedIntent());
        assertFalse(answer.answer().contains(doc.excerpt()));
        assertTrue(answer.sources().isEmpty());
    }

    @Test void liveListingFactsAreNotRewrittenByAi() {
        var request = request("Xe này giá bao nhiêu?");
        var fact = new ChatbotResponse("Giá chào bán 30.000.000 VND", "marketplace_detail", List.of());
        when(marketplace.answer(request)).thenReturn(fact);
        assertSame(fact, service.ask(request));
        verifyNoInteractions(gemini);
    }
    @Test void unrelatedQuestionsHaveOneFixedAnswerWithoutAnyLookup() {
        for (String question : List.of("Tổng thống Mỹ là ai?", "Thu do Phap?", "Trái đất nặng bao nhiêu?",
            "Tư vấn điện thoại khoảng 20 triệu", "Pin điện thoại nào dùng lâu?",
            "So sánh đội bóng nào hay hơn?", "Xin số hotline của tổng thống Mỹ",
            "Phương thức giao dịch chứng khoán trên trang web là gì?")) {
            var response = service.ask(request(question));
            assertEquals("out_of_scope", response.matchedIntent(), question);
            assertEquals(ChatbotScope.REFUSAL, response.answer());
            assertTrue(response.sources().isEmpty());
            assertTrue(response.recommendations().isEmpty());
        }
        verifyNoInteractions(marketplace, knowledge, gemini);
    }

    @Test void aListingFollowUpNeedsContextAndDoesNotOpenOtherTopics() {
        var followUp = request("Cho tôi xem hình ảnh");
        assertEquals("out_of_scope", service.ask(followUp).matchedIntent());
        conversation.seed("another", List.of(new ChatbotConversationService.Turn("user", "Tìm Honda Air Blade")));
        var contextual = new ChatbotAskRequest(followUp.effectiveMessage(), null, "another");
        var listing = new ChatbotResponse("Đây là ảnh trong tin đăng.", "marketplace_images", List.of());
        when(marketplace.answer(contextual)).thenReturn(listing);
        assertSame(listing, service.ask(contextual));
        var offTopic = new ChatbotAskRequest("Tổng thống Mỹ là ai?", null, "another");
        assertEquals("out_of_scope", service.ask(offTopic).matchedIntent());
        verify(marketplace).answer(contextual);
        verifyNoMoreInteractions(marketplace);
        verifyNoInteractions(knowledge, gemini);
    }
    @Test void databaseFailureDoesNotGenerateMadeUpPrices() {
        when(marketplace.answer(any())).thenThrow(new DataAccessResourceFailureException("offline"));
        assertEquals("listing_data_unavailable", service.ask(request("Tìm xe dưới 30 triệu")).matchedIntent());
        verifyNoInteractions(gemini);
    }
    @Test void validationAndDiagnosticsUseSameRouting() {
        assertThrows(ResponseStatusException.class, () -> service.ask(request(" ")));
        assertThrows(ResponseStatusException.class, () -> service.ask(request("a".repeat(1201))));
        assertThrows(ResponseStatusException.class, () -> service.ask(new ChatbotAskRequest("hi", null, "a".repeat(129))));
        assertEquals("help_avatar", service.debug(request("Đổi ảnh đại diện")).matchedIntent());
        verify(gemini, never()).generateConversationAnswer(anyString(), anyString());
    }
}
