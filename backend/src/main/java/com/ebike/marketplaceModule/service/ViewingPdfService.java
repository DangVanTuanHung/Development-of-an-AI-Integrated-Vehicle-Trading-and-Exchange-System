package com.ebike.marketplaceModule.service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ViewingPdfService {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("HH:mm, EEEE dd/MM/yyyy", Locale.forLanguageTag("vi-VN"))
        .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final Set<String> DOWNLOADABLE = Set.of("CONFIRMED", "COMPLETED", "NO_SHOW");
    private static final List<Path> FONTS = List.of(
        Path.of("/usr/share/fonts/dejavu/DejaVuSans.ttf"),
        Path.of("/usr/share/fonts/ttf-dejavu/DejaVuSans.ttf"),
        Path.of("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
        Path.of("C:/Windows/Fonts/arial.ttf")
    );
    private final ViewingStore store;

    public ViewingPdfService(ViewingStore store) { this.store = store; }

    public byte[] create(String username, UUID requestId) {
        // ViewingStore.detail checks that the requester is the buyer or seller.
        Map<String,Object> request = store.detail(username, requestId);
        Object appointmentValue = request.get("appointment");
        String status = String.valueOf(request.get("status"));
        if (!DOWNLOADABLE.contains(status) || !(appointmentValue instanceof Map<?,?> appointment)
                || !status.equals(appointment.get("status"))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Chỉ tải PDF cho lịch đã được hai bên xác nhận.");
        }
        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            Path fontPath = FONTS.stream().filter(Files::isRegularFile).findFirst()
                .orElseThrow(() -> new IllegalStateException("Không tìm thấy phông chữ Unicode để tạo PDF lịch xem xe."));
            PDType0Font font = PDType0Font.load(document, fontPath.toFile());
            PDPage page = new PDPage(PDRectangle.A4);
            document.addPage(page);
            try (PDPageContentStream canvas = new PDPageContentStream(document, page)) {
                canvas.setNonStrokingColor(61, 35, 123);
                canvas.addRect(0, 755, page.getMediaBox().getWidth(), 87);
                canvas.fill();
                canvas.setNonStrokingColor(255, 255, 255);
                line(canvas, font, 23, 44, 791, "MOTIONX");
                line(canvas, font, 14, 44, 766, "PHIẾU HẸN XEM XE");
                canvas.setNonStrokingColor(40, 34, 58);
                float y = 723;
                y = field(canvas, font, y, "Mã lịch hẹn", String.valueOf(appointment.get("publicId")));
                y = field(canvas, font, y, "Phương tiện", request.get("listingTitle"));
                y = field(canvas, font, y, "Trạng thái", switch (status) {
                    case "COMPLETED" -> "Buổi xem xe đã hoàn thành";
                    case "NO_SHOW" -> "Buổi xem xe được báo không diễn ra";
                    default -> "Hai bên đã xác nhận lịch";
                });
                y = field(canvas, font, y, "Bắt đầu (giờ Việt Nam)", DATE.format(instant(appointment.get("startsAt"))));
                y = field(canvas, font, y, "Kết thúc (giờ Việt Nam)", DATE.format(instant(appointment.get("endsAt"))));
                y = field(canvas, font, y, "Địa điểm", appointment.get("locationLabel"));
                y = field(canvas, font, y, "Địa chỉ", appointment.get("address"));
                y = field(canvas, font, y, "Người mua", request.get("buyerName"));
                y = field(canvas, font, y, "SĐT người mua", phone(request.get("buyerPhone")));
                y = field(canvas, font, y, "Người bán", request.get("sellerName"));
                y = field(canvas, font, y, "SĐT người bán", phone(request.get("sellerPhone")));
                canvas.setNonStrokingColor(100, 89, 119);
                line(canvas, font, 9, 44, Math.max(55, y - 22), "Thông tin được lấy từ lịch xem xe trên MOTIONX. Hãy liên hệ đối phương trước buổi hẹn.");
            }
            document.save(output);
            return output.toByteArray();
        } catch (IOException error) {
            throw new IllegalStateException("Không thể tạo PDF lịch xem xe.", error);
        }
    }

    private static float field(PDPageContentStream canvas, PDType0Font font, float y, String label, Object value) throws IOException {
        canvas.setNonStrokingColor(97, 76, 132);
        line(canvas, font, 10, 44, y, label.toUpperCase(Locale.forLanguageTag("vi-VN")));
        canvas.setNonStrokingColor(40, 34, 58);
        for (String text : wrap(font, 12, String.valueOf(value == null ? "Chưa cập nhật" : value), 500)) {
            y -= 19;
            line(canvas, font, 12, 44, y, text);
        }
        return y - 21;
    }

    private static List<String> wrap(PDType0Font font, int size, String raw, int width) throws IOException {
        List<String> result = new ArrayList<>();
        String current = "";
        for (String word : safe(font, raw).split("\\s+")) {
            if (word.isEmpty()) continue;
            String candidate = current.isEmpty() ? word : current + " " + word;
            if (font.getStringWidth(candidate) * size / 1000 <= width) { current = candidate; continue; }
            if (!current.isEmpty()) { result.add(current); current = ""; }
            for (int index = 0; index < word.length(); index++) {
                String next = current + word.charAt(index);
                if (font.getStringWidth(next) * size / 1000 > width && !current.isEmpty()) {
                    result.add(current);
                    current = "" + word.charAt(index);
                } else current = next;
            }
        }
        result.add(current.isEmpty() ? "Chưa cập nhật" : current);
        return result;
    }

    private static String safe(PDType0Font font, String raw) throws IOException {
        StringBuilder clean = new StringBuilder();
        for (int point : raw.codePoints().toArray()) {
            if (Character.isISOControl(point)) { clean.append(' '); continue; }
            String glyph = new String(Character.toChars(point));
            try { font.getStringWidth(glyph); clean.append(glyph); }
            catch (IllegalArgumentException exception) { clean.append('?'); }
        }
        return clean.toString();
    }

    private static void line(PDPageContentStream canvas, PDType0Font font, int size, float x, float y, String text) throws IOException {
        canvas.beginText();
        canvas.setFont(font, size);
        canvas.newLineAtOffset(x, y);
        canvas.showText(safe(font, text));
        canvas.endText();
    }

    private static String phone(Object value) {
        return value == null || value.toString().isBlank() ? "Chưa cập nhật" : value.toString();
    }

    private static Instant instant(Object value) {
        if (value instanceof Date date) return date.toInstant();
        if (value instanceof OffsetDateTime date) return date.toInstant();
        if (value instanceof Instant date) return date;
        return Instant.parse(String.valueOf(value));
    }
}
