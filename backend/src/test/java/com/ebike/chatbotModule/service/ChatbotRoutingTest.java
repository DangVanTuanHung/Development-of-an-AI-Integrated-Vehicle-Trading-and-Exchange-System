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
    private final ChatbotService service = new ChatbotService(products, showrooms, gemini,
        mock(PdfKnowledgeBaseService.class), marketplace, conversation);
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
    @Test void unknownTopicIsNotAutomaticallyRejectedAsOutOfScope() {
        when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn("Paris.");
        assertEquals("general_ai", service.ask(request("Thủ đô Pháp?")).matchedIntent());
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
