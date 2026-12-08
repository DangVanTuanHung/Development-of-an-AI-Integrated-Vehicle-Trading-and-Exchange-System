package com.ebike.chatbotModule.service;

import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import com.ebike.chatbotModule.dto.response.ChatbotResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ChatbotHistoryService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public ChatbotHistoryService(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public record ConversationSummary(String chatId, String preview, Instant updatedAt) {}
    public record HistoryMessage(long id, String role, String text, JsonNode recommendations, JsonNode sources, Instant createdAt) {}
    public record ImportMessage(String role, String text, JsonNode recommendations, JsonNode sources) {}
    public record ImportRequest(String chatId, List<ImportMessage> messages) {}

    public List<ConversationSummary> list(String username) {
        return jdbc.query("""
            SELECT s.chat_id, COALESCE((SELECT m.text FROM ebike_chatbot.chat_messages m
                WHERE m.session_id = s.id AND m.role = 'user' ORDER BY m.id LIMIT 1), ''), s.updated_at
            FROM ebike_chatbot.chat_sessions s
            JOIN ebike_auth.users u ON u.id = s.user_id
            WHERE u.username = ? ORDER BY s.updated_at DESC LIMIT 30
            """, (rs, row) -> new ConversationSummary(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant()), username);
    }

    public List<HistoryMessage> messages(String username, String chatId) {
        validateChatId(chatId);
        List<HistoryMessage> rows = jdbc.query("""
            SELECT m.id, m.role, m.text, m.recommendations::text, m.sources::text, m.created_at
            FROM ebike_chatbot.chat_messages m
            JOIN ebike_chatbot.chat_sessions s ON s.id = m.session_id
            JOIN ebike_auth.users u ON u.id = s.user_id
            WHERE u.username = ? AND s.chat_id = ? ORDER BY m.id DESC LIMIT 100
            """, this::message, username, chatId);
        Collections.reverse(rows);
        return rows;
    }

    @Transactional
    public void record(String username, ChatbotAskRequest request, ChatbotResponse response) {
        if (request.chatId() == null || request.chatId().isBlank()) return;
        long sessionId = ensureSession(username, request.chatId());
        insert(sessionId, "user", request.effectiveMessage(), "[]", "[]");
        insert(sessionId, "assistant", response.answer(), json(response.recommendations()), json(response.sources()));
    }

    @Transactional
    public void importHistory(String username, ImportRequest request) {
        if (request == null || request.messages() == null || request.messages().isEmpty() || request.messages().size() > 50)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Lịch sử trò chuyện không hợp lệ");
        validateChatId(request.chatId());
        for (ImportMessage message : request.messages()) {
            if (message == null || !("user".equals(message.role()) || "assistant".equals(message.role()))
                || message.text() == null || message.text().isBlank() || message.text().length() > 4000)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tin nhắn không hợp lệ");
        }
        long sessionId = ensureSession(username, request.chatId());
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM ebike_chatbot.chat_messages WHERE session_id = ?", Integer.class, sessionId);
        if (count != null && count > 0) return;
        for (ImportMessage message : request.messages())
            insert(sessionId, message.role(), message.text(), json(message.recommendations()), json(message.sources()));
    }

    private long ensureSession(String username, String chatId) {
        validateChatId(chatId);
        Long id = jdbc.queryForObject("""
            INSERT INTO ebike_chatbot.chat_sessions(user_id, chat_id)
            SELECT id, ? FROM ebike_auth.users WHERE username = ?
            ON CONFLICT (user_id, chat_id) DO UPDATE SET updated_at = now()
            RETURNING id
            """, Long.class, chatId, username);
        if (id == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không hợp lệ");
        return id;
    }

    private void insert(long sessionId, String role, String text, String recommendations, String sources) {
        jdbc.update("""
            INSERT INTO ebike_chatbot.chat_messages(session_id, role, text, recommendations, sources)
            VALUES (?, ?, ?, ?::jsonb, ?::jsonb)
            """, sessionId, role, text, recommendations, sources);
    }

    private HistoryMessage message(ResultSet rs, int row) throws SQLException {
        try {
            return new HistoryMessage(rs.getLong(1), rs.getString(2), rs.getString(3),
                mapper.readTree(rs.getString(4)), mapper.readTree(rs.getString(5)), rs.getTimestamp(6).toInstant());
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
            throw new SQLException("Invalid chatbot history JSON", exception);
        }
    }

    private String json(Object value) {
        try { return mapper.writeValueAsString(value == null ? List.of() : value); }
        catch (com.fasterxml.jackson.core.JsonProcessingException exception) { throw new IllegalStateException(exception); }
    }

    private void validateChatId(String chatId) {
        if (chatId == null || chatId.isBlank() || chatId.length() > 128)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã trò chuyện không hợp lệ");
    }
}
