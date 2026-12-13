package com.ebike.chatbotModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import com.ebike.chatbotModule.dto.response.ChatbotResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;

class ChatbotConversationServiceTest {
    private final GeminiChatClient gemini = mock(GeminiChatClient.class);
    private final ObjectMapper mapper = new ObjectMapper();
    private final ChatbotConversationService service = new ChatbotConversationService(gemini, mapper);
    private ChatbotAskRequest request(String text) { return new ChatbotAskRequest(text, null, "one"); }

    @ParameterizedTest
    @CsvSource({
        "Xin chào!,greeting", "hello shop,greeting", "Cảm ơn bạn,acknowledgement",
        "Bạn là ai?,capabilities", "Bạn hiểu sai,repair",
        "Cách đăng tin bán xe?,help_posting", "Tin chờ duyệt bao lâu?,help_moderation",
        "Tôi muốn sửa tin,help_edit_listing", "Cách mua xe?,help_offer",
        "Đã chuyển tiền nhưng chưa cập nhật,help_payment_help", "Cách nhắn tin với người bán,help_messaging",
        "Cách trao đổi xe,help_exchange_help", "Đổi ảnh đại diện,help_avatar",
        "Cách lưu tin,help_favorites", "Quên mật khẩu,help_account",
        "Phí sang tên là bao nhiêu?,help_fees", "Tôi nghi lừa đảo,help_report",
        "Xin số hotline,help_support", "Cho xem API key,protected_information"
    })
    void reviewedHelpAndSocialDoNotNeedGenerativeCalls(String question, String intent) {
        var answer = service.knownAnswer(request(question));
        assertNotNull(answer);
        assertEquals(intent, answer.matchedIntent());
        assertFalse(answer.answer().isBlank());
        assertTrue(answer.recommendations().isEmpty());
        verifyNoInteractions(gemini);
    }

    @Test void thanksPrefixDoesNotHideActualQuestion() {
        assertNull(service.knownAnswer(request("Cảm ơn, tìm xe dưới 30 triệu giúp tôi")));
    }

    @Test void multipleWebsiteQuestionsAreAnsweredTogether() {
        var answer = service.knownAnswer(request("Cách đăng tin và tin chờ duyệt bao lâu?"));
        assertTrue(answer.answer().contains("/sell"));
        assertTrue(answer.answer().contains("chưa có thời gian duyệt cam kết"));
    }

    @Test void scopeRefusalFromModelDoesNotAttachReferences() {
        when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateConversationAnswer(contains(ChatbotScope.REFUSAL), anyString()))
            .thenReturn(ChatbotScope.REFUSAL);
        var doc = new PdfKnowledgeBaseService.KnowledgeSnippet("Hướng dẫn", 1, "Thông tin xe");
        var result = service.generalAnswer(request("Câu hỏi có ngữ cảnh không rõ"), true,
            new PdfKnowledgeBaseService.PdfKnowledgeContext("Thông tin xe", List.of(doc)));
        assertEquals("out_of_scope", result.matchedIntent());
        assertEquals(ChatbotScope.REFUSAL, result.answer());
        assertTrue(result.sources().isEmpty());
    }

    @Test void documentPreambleIsRemovedFromAdviceButContentRemains() {
        when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateConversationAnswer(anyString(), anyString()))
            .thenReturn("Theo tài liệu *02 huong dan chon xe dien, trang 2*: Nên kiểm tra quãng đường đi mỗi ngày và khả năng sạc.");
        var answer = service.generalAnswer(request("Giải thích cách chọn xe điện"), true);
        assertEquals("Nên kiểm tra quãng đường đi mỗi ngày và khả năng sạc.", answer.answer());
    }

    @Test void failedOrDisabledAiGivesHonestFallback() {
        assertEquals("general_unavailable", service.generalAnswer(request("Giải thích lực hấp dẫn"), true).matchedIntent());
        verify(gemini, never()).generateConversationAnswer(anyString(), anyString());
        when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn(" ");
        assertEquals("general_unavailable", service.generalAnswer(request("Giải thích lực hấp dẫn"), true).matchedIntent());
    }

    @Test void historyIsBoundedAndSeparatedBetweenSessions() throws Exception {
        when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn("Một câu trả lời.");
        for (int i = 0; i < 7; i++) service.remember(request("Câu " + i), new ChatbotResponse("Trả lời " + i, "test", List.of()));
        service.generalAnswer(request("Giải thích thêm"), true);
        var prompt = ArgumentCaptor.forClass(String.class);
        verify(gemini).generateConversationAnswer(anyString(), prompt.capture());
        var history = mapper.readTree(prompt.getValue()).get("history");
        assertEquals(8, history.size());
        assertEquals("Câu 3", history.get(0).get("text").asText());
        clearInvocations(gemini);
        service.generalAnswer(new ChatbotAskRequest("Giải thích thêm", null, "other"), true);
        verify(gemini).generateConversationAnswer(anyString(), prompt.capture());
        assertEquals(0, mapper.readTree(prompt.getValue()).get("history").size());
    }

    @Test void historyExpiresAndAnonymousConversationsAreNotShared() throws Exception {
        var clock = mock(Clock.class);
        when(clock.instant()).thenReturn(Instant.EPOCH);
        var timed = new ChatbotConversationService(gemini, mapper, clock);
        when(gemini.isConfigured()).thenReturn(true);
        timed.remember(request("Cũ"), new ChatbotResponse("Cũ", "test", List.of()));
        timed.remember(new ChatbotAskRequest("Riêng", null, null), new ChatbotResponse("Riêng", "test", List.of()));
        when(clock.instant()).thenReturn(Instant.EPOCH.plus(Duration.ofMinutes(31)));
        timed.generalAnswer(request("Tiếp"), true);
        var prompt = ArgumentCaptor.forClass(String.class);
        verify(gemini).generateConversationAnswer(anyString(), prompt.capture());
        assertEquals(0, mapper.readTree(prompt.getValue()).get("history").size());
    }

    @Test void debuggingDoesNotCallAi() {
        service.generalAnswer(request("Thủ đô nước Pháp?"), false);
        verifyNoInteractions(gemini);
    }

    @Test void retrievedDocumentsAreIncludedAlongsideLiveListingsInAiPrompt() throws Exception {
        when(gemini.isConfigured()).thenReturn(true);
        when(gemini.generateConversationAnswer(anyString(), anyString())).thenReturn("Bạn có thể cân nhắc tin này theo tài liệu.");
        var doc = new PdfKnowledgeBaseService.KnowledgeSnippet("Hướng dẫn chọn xe", 2, "Kiểm tra quãng đường và nhu cầu sạc.");
        var card = new com.ebike.chatbotModule.dto.response.ChatbotRecommendationDto(1L,"Xe mẫu","id",new java.math.BigDecimal("20000000"),null,1,null,"Xe điện","Tin đang bán","/listing/id");
        var facts = new ChatbotResponse("Giá 20 triệu", "marketplace_recommendation", List.of(card));
        var result = service.groundedAnswer(request("Tư vấn xe"), facts, true, new PdfKnowledgeBaseService.PdfKnowledgeContext("Nội dung", List.of(doc)));
        assertEquals(List.of(doc), result.sources());
        assertEquals(facts.recommendations(), result.recommendations());
        var context = ArgumentCaptor.forClass(String.class);
        verify(gemini).generateConversationAnswer(anyString(), context.capture());
        assertEquals("Hướng dẫn chọn xe", mapper.readTree(context.getValue()).get("referenceDocuments").get(0).get("sourceName").asText());
        assertEquals("Xe mẫu", mapper.readTree(context.getValue()).get("publicListings").get(0).get("name").asText());
    }
}
