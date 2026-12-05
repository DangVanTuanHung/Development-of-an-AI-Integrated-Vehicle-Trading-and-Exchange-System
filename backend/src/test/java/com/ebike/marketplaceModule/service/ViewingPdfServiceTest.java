package com.ebike.marketplaceModule.service;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ViewingPdfServiceTest {
    @Test void confirmedPdfContainsAppointmentAndBothContacts() throws Exception {
        ViewingStore store = mock(ViewingStore.class);
        UUID requestId = UUID.randomUUID();
        Map<String,Object> request = new HashMap<>();
        request.put("status", "CONFIRMED");
        request.put("listingTitle", "Xe điện thử nghiệm");
        request.put("buyerName", "Người mua");
        request.put("sellerName", "Người bán");
        request.put("buyerPhone", "0912345678");
        request.put("sellerPhone", "0987654321");
        request.put("appointment", Map.of(
            "publicId", UUID.randomUUID(), "status", "CONFIRMED",
            "startsAt", Timestamp.from(Instant.parse("2026-11-20T02:00:00Z")),
            "endsAt", Timestamp.from(Instant.parse("2026-11-20T03:00:00Z")),
            "locationLabel", "Quán cà phê", "address", "123 Nguyễn Huệ, TP HCM"
        ));
        when(store.detail("buyer", requestId)).thenReturn(request);

        byte[] pdf = new ViewingPdfService(store).create("buyer", requestId);
        assertTrue(pdf.length > 1000);
        try (PDDocument document = PDDocument.load(pdf)) {
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("Xe điện thử nghiệm"));
            assertTrue(text.contains("0912345678"));
            assertTrue(text.contains("0987654321"));
            assertTrue(text.contains("123 Nguyễn Huệ"));
        }
    }

    @Test void pendingRequestCannotDownloadPdf() {
        ViewingStore store = mock(ViewingStore.class);
        UUID requestId = UUID.randomUUID();
        when(store.detail("buyer", requestId)).thenReturn(Map.of("status", "PROPOSED"));
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> new ViewingPdfService(store).create("buyer", requestId));
        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
    }
}
