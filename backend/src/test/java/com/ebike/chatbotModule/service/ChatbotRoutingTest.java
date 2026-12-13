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
    @Test void generalVehicleKnowledgeGoesToExplanation() {
        when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn("Xe điện dùng động cơ điện.");
        assertEquals("general_ai", service.ask(request("Xe điện là gì?")).matchedIntent());
        verifyNoInteractions(marketplace);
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
            "So sánh đội bóng nào hay hơn?", "Xin số hotline của tổng thống Mỹ")) {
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
