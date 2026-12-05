package com.ebike.chatbotModule.service;

import com.ebike.chatbotModule.dto.request.ChatbotAskRequest;
import com.ebike.chatbotModule.dto.response.ChatbotRecommendationDto;
import com.ebike.chatbotModule.dto.response.ChatbotResponse;
import com.ebike.marketplaceModule.dto.ListingResponse;
import com.ebike.marketplaceModule.service.MarketplaceListingService;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.regex.*;
import org.springframework.stereotype.Service;

/** Answers listing facts from current public records, without generated prices or specifications. */
@Service
public class MarketplaceChatAdvisor {
    private static final Pattern DISTANCE = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*km\\b");
    private static final Duration SESSION_TTL = Duration.ofMinutes(30);
    private final MarketplaceListingService listings;
    private final Clock clock;
    private final Map<String, Session> sessions = new LinkedHashMap<>();
    @org.springframework.beans.factory.annotation.Autowired
    public MarketplaceChatAdvisor(MarketplaceListingService listings) { this(listings, Clock.systemUTC()); }
    MarketplaceChatAdvisor(MarketplaceListingService listings, Clock clock) { this.listings = listings; this.clock = clock; }

    public ChatbotResponse answer(ChatbotAskRequest request) {
        String message = normalize(request.effectiveMessage());
        Session previous = session(request.chatId());
        Budget budget = budget(message);
        int ordinal = selectedOrdinal(message);
        boolean compare = has(message, "so sanh");
        boolean cheaper = has(message, "re hon", "gia thap hon");
        boolean followup = ordinal > 0 || has(message, "xe nay", "xe do", "mau nay", "mau do", "cac xe nay", "cac xe do",
            "cac mau nay", "cac mau do", "hinh anh", "anh xe", "gia bao nhieu", "bao nhieu tien", "so sanh", "re hon", "con khong")
            || previous != null && has(message, "o dau", "bao nhieu", "thuong luong", "di duoc bao xa");
        boolean policy = has(message, "bao hanh", "tra gop", "doi tra", "hoan tien", "thanh toan", "dat coc");
        boolean hasPage = request.currentVehicleId() != null && !request.currentVehicleId().isBlank();
        if (policy && !hasPage && (previous == null || previous.ids().isEmpty())) {
            return response("marketplace_policy", "Chính sách bảo hành, trả góp, đổi trả và thanh toán có thể khác nhau giữa từng người bán. Mình chưa có dữ liệu xác nhận cho xe bạn hỏi. Bạn hãy mở tin đăng cụ thể và nhắn người bán để xác nhận điều kiện trước khi giao dịch.", List.of());
        }
        List<ListingResponse> available = listings.publicListings().stream()
            .filter(l -> "PUBLISHED".equals(l.status())).toList();
        boolean needsForm = message.startsWith("doi nhu cau. tu van mua xe theo bieu mau");
        Matcher notes = Pattern.compile("mong muon bo sung:\\s*([^;]+)").matcher(message);
        String nameQuery = needsForm ? (notes.find() ? notes.group(1) : "") : message;
        List<ListingResponse> named = namedListings(nameQuery, available);
        Matcher modelMatch = Pattern.compile("\\b(vf\\s*\\d+|evo\\s*\\d+|weaver\\s*\\d+|m\\d{3})\\b").matcher(message);
        boolean missingExactModel = false;
        if (modelMatch.find() && !compare) {
            String wantedModel = modelMatch.group(1).replaceAll("\\s+", "");
            List<ListingResponse> modelMatches = named.stream().filter(l -> normalize(l.title()).replaceAll("\\s+", "").contains(wantedModel)).toList();
            missingExactModel = modelMatches.isEmpty();
            named = modelMatches;
        }
        if (named.isEmpty() && !followup && budget == null && category(message) == null && !has(message, "xe", "oto", "o to", "tin dang", "ngan sach",
            "trieu", " ty", "tu van", "di lam", "di hoc", "sinh vien", "gia", "so sanh", "con khong", "thong so", "pin", "sac", "bao hanh", "tra gop")) return null;

        Map<Long, String> categories = new HashMap<>();
        for (Map<String, Object> category : listings.categories()) {
            categories.put(((Number) category.get("id")).longValue(), String.valueOf(category.get("name")));
        }
        ListingResponse current = available.stream()
            .filter(l -> l.publicId().toString().equals(request.currentVehicleId())).findFirst().orElse(null);
        if (hasPage && current == null && named.isEmpty() && (followup || has(message, "gia", "thong tin", "chi tiet", "con", "pin"))) {
            return response("marketplace_unavailable", "Tin bạn đang xem không còn trong danh sách đang bán công khai. Mình không dùng dữ liệu cũ để báo giá hay khẳng định xe còn bán. Bạn hãy kiểm tra trạng thái trên trang chi tiết hoặc liên hệ người đăng.", List.of());
        }

        List<ListingResponse> remembered = previous == null ? List.of() : available.stream()
            .filter(l -> previous.ids().contains(l.publicId())).sorted(Comparator.comparingInt(l -> previous.ids().indexOf(l.publicId()))).toList();
        String category = category(message);
        if (budget != null && (budget.min() != null && budget.min().signum() <= 0
            || budget.max() != null && budget.max().signum() <= 0
            || budget.min() != null && budget.max() != null && budget.min().compareTo(budget.max()) > 0)) {
            return response("marketplace_budget_clarify", "Khoảng ngân sách chưa hợp lệ. Bạn hãy ghi mức thấp trước, mức cao sau, ví dụ 20–30 triệu, hoặc cho mình một mức tối đa dương.", List.of());
        }
        if (budget == null && has(message, "ngan sach", "duoi", "toi da", "khong qua") && message.matches(".*\\d.*")
            && !message.matches(".*\\d\\s*km.*")) {
            return response("marketplace_budget_clarify", "Bạn muốn nói mức tiền đó theo triệu, tỷ hay đồng? Ví dụ: dưới 30 triệu hoặc tối đa 500.000.000đ.", List.of());
        }
        boolean search = missingExactModel || named.isEmpty() && category != null && previous == null && ordinal == 0 || cheaper || budget != null || category != null && !followup || has(message, "tim xe", "goi y", "tu van", "xe nao",
            "mau nao", "di lam", "di hoc", "sinh vien", "can mua", "muon mua", "re nhat", "di xa nhat", "nhanh nhat", "ngan sach", "san pham", "danh sach", "dang co")
            || current == null && has(message, "doi xe", "trao doi")
            || named.isEmpty() && current == null && previous == null && ordinal == 0 && has(message, "xe", "oto", "o to") && has(message, "con khong", "co khong", "ban khong");
        if (ordinal > 0 && (previous == null || ordinal > previous.ids().size())) {
            return response("marketplace_clarify", "Mình chưa có tin ở vị trí đó trong danh sách vừa gợi ý. Bạn có thể nhập tên xe hoặc chọn một tin đang hiển thị bên dưới.", cards(remembered, categories));
        }
        List<ListingResponse> ordinalSelection = ordinal > 0 ? remembered.stream()
            .filter(l -> l.publicId().equals(previous.ids().get(ordinal - 1))).toList() : List.of();
        List<ListingResponse> selected = !named.isEmpty() ? named
            : ordinal > 0 ? ordinalSelection
            : compare && remembered.size() > 1 ? remembered
            : !search && current != null ? List.of(current)
            : followup && !cheaper ? remembered : List.of();

        if (compare && selected.size() == 1) {
            return response("marketplace_compare_clarify", "Mình mới xác định được một tin. Bạn muốn so sánh với mẫu xe nào nữa?", cards(selected, categories));
        }
        if (!selected.isEmpty() && !cheaper && budget == null && !has(message, "di xa nhat", "nhanh nhat")) {
            if (selected.size() > 1 && !compare && !has(message, "cac", "nhung", "hinh anh", "gia")) {
                return response("marketplace_clarify", "Mình tìm thấy nhiều tin phù hợp. Bạn muốn hỏi xe nào trong các tin bên dưới?", cards(selected.stream().limit(3).toList(), categories));
            }
            // Keep the displayed ordering so "the second one" still refers to the same list.
            if (ordinal == 0) remember(request.chatId(), selected, previous == null ? Filters.empty() : previous.filters());
            return detail(message, selected.stream().limit(3).toList(), categories, compare);
        }
        if (followup && !search && selected.isEmpty()) {
            return response("marketplace_missing_context", "Mình chưa xác định được xe bạn đang hỏi, hoặc tin trước đó không còn công khai. Bạn hãy mở tin đăng hoặc nhập tên xe cụ thể nhé.", List.of());
        }
        if (compare && selected.size() < 2 && named.isEmpty() && budget == null) {
            return response("marketplace_compare_clarify", "Bạn muốn so sánh những xe nào? Hãy nhập tên ít nhất hai mẫu hoặc tìm xe theo ngân sách trước.", List.of());
        }
        if (!search && selected.isEmpty()) {
            return response("marketplace_clarify", "Bạn muốn xem thông tin mẫu xe nào? Hãy nhập tên xe, mở tin cụ thể hoặc cho mình biết ngân sách để tìm đúng tin đang bán.", List.of());
        }
        boolean fresh = has(message, "tim lai", "bat dau lai", "doi nhu cau");
        Filters old = previous == null || fresh || current != null ? Filters.empty() : previous.filters();
        if (cheaper && current != null && category == null) category = category(normalize(categories.get(current.categoryId())));
        String province = available.stream().map(ListingResponse::province).filter(Objects::nonNull)
            .filter(p -> has(message, provinceKey(p))).findFirst().orElse(null);
        if (province == null && has(message, "hcm", "sai gon", "ho chi minh")) province = "ho chi minh";
        if (province == null && has(message, "ha noi")) province = "ha noi";
        if (province == null) {
            Matcher place = Pattern.compile("(?:\\bo\\b(?!\\s+to\\b)|\\btai\\b|khu vuc)\\s+([a-z]+(?:[ .][a-z]+){0,5}?)(?=\\s+(?:duoi|tren|tu|toi da|ngan sach|co|ho tro)\\b|[?,;]|$)").matcher(message);
            if (place.find()) province = place.group(1);
        }
        boolean electric = has(message, "xe dien", "xe may dien", "xe dap dien", "o to dien")
            || Pattern.compile("\\bvf\\s*\\d+\\b").matcher(message).find()
            || cheaper && current != null && "ELECTRIC".equals(current.fuelType());
        boolean exchange = has(message, "trao doi", "doi xe") && !has(message, "khong trao doi", "khong doi xe", "chi mua");
        Integer distance = dailyDistance(message);
        Filters filters = new Filters(budget != null ? budget : old.budget(),
            category != null ? category : old.category(), province != null ? provinceKey(province) : old.province(),
            category != null ? electric : electric || old.electric(),
            exchange || (!has(message, "khong doi", "khong trao doi", "chi mua") && old.exchange()),
            distance != null ? distance : old.distance());
        if (filters.budget() == null && filters.category() == null && filters.province() == null
            && !filters.exchange() && filters.distance() == null && named.isEmpty()
            && !cheaper && !has(message, "re nhat", "di xa nhat", "nhanh nhat", "toc do", "danh sach", "dang co", "san pham", "can mua", "muon mua", "co khong", "con khong", "ban khong")) {
            return response("marketplace_clarify", "Bạn đang tìm ô tô, xe máy hay xe điện, và ngân sách tối đa khoảng bao nhiêu? Mình sẽ lọc tin đang bán theo đúng nhu cầu của bạn.", List.of());
        }
        if (has(message, "nhanh nhat", "toc do")) {
            return response("marketplace_missing_specs", "Tin đăng hiện chưa có trường tốc độ tối đa để so sánh đáng tin cậy. Mình không thể kết luận xe nào nhanh nhất. Bạn có thể chọn so sánh giá, năm sản xuất, số km đã đi hoặc tầm hoạt động được người bán khai báo.", List.of());
        }
        final BigDecimal cheaperThan = cheaper ? (current != null ? current.price() : remembered.stream()
            .map(ListingResponse::price).filter(Objects::nonNull).min(BigDecimal::compareTo).orElse(null)) : null;
        if (cheaper && cheaperThan == null) {
            return response("marketplace_missing_context", "Bạn muốn tìm xe rẻ hơn mẫu nào? Hãy mở tin xe đó hoặc cho mình biết mức giá tối đa.", List.of());
        }
        boolean longestRange = has(message, "di xa nhat", "quang duong xa nhat");
        boolean requestedModelMissing = missingExactModel || named.isEmpty() && has(message, "bmw", "porsche", "mercedes", "tesla", "toyota", "mazda", "kia", "hyundai", "byd", "vinfast", "yadea", "honda", "yamaha", "zero")
            || named.isEmpty() && !hasPage && has(message, "xe") && has(message, "co khong", "con khong", "ban khong");
        Matcher formCategory = Pattern.compile("loai xe:\\s*([^;]+)").matcher(message);
        final String exactCategory = message.startsWith("doi nhu cau. tu van mua xe theo bieu mau") && formCategory.find() ? formCategory.group(1).trim() : null;
        List<ListingResponse> candidates = (requestedModelMissing ? List.<ListingResponse>of() : named.isEmpty() ? available : named).stream()
            .filter(l -> matches(l, filters, categories))
            .filter(l -> exactCategory == null || exactCategory.equals(normalize(categories.get(l.categoryId()))))
            .filter(l -> cheaperThan == null || l.price().compareTo(cheaperThan) < 0)
            .filter(l -> !longestRange || validRange(l.rangeKm()))
            .sorted(longestRange ? Comparator.comparing(ListingResponse::rangeKm, Comparator.reverseOrder())
                : Comparator.comparing(ListingResponse::price))
            .limit(3).toList();
        remember(request.chatId(), candidates, filters);
        if (candidates.isEmpty()) {
            // Preserve vehicle type, exchange requirements and explicit cheaper-than bounds.
            // Only relax preferences with a visible explanation; never call alternatives exact matches.
            Filters related = new Filters(null, filters.category(), null, filters.electric(), filters.exchange(), null);
            List<ListingResponse> alternatives = (named.isEmpty() ? available : named).stream()
                .filter(l -> matches(l, related, categories))
                .filter(l -> exactCategory == null || exactCategory.equals(normalize(categories.get(l.categoryId()))))
                .filter(l -> cheaperThan == null || l.price().compareTo(cheaperThan) < 0)
                .filter(l -> !longestRange || validRange(l.rangeKm()))
                .sorted(Comparator.<ListingResponse>comparingInt(l -> differences(l, filters).size())
                    .thenComparing(l -> budgetGap(l.price(), filters.budget()))
                    .thenComparing(ListingResponse::price)
                    .thenComparing(l -> l.publicId().toString()))
                .limit(3).toList();
            remember(request.chatId(), alternatives, filters);
            boolean differentType = alternatives.isEmpty();
            if (differentType) {
                alternatives = available.stream().filter(l -> l.price() != null && l.price().signum() > 0)
                    .filter(l -> !has(normalize(categories.get(l.categoryId())), "phu tung") || "phu tung".equals(filters.category()))
                    .filter(l -> cheaperThan == null || matches(l, related, categories) && l.price().compareTo(cheaperThan) < 0)
                    .filter(l -> !filters.exchange() || l.exchangeAllowed() || "EXCHANGE".equals(l.listingType()) || "SALE_OR_EXCHANGE".equals(l.listingType()))
                    .sorted(Comparator.comparing((ListingResponse l) -> budgetGap(l.price(), filters.budget()))
                        .thenComparing(ListingResponse::price)).limit(3).toList();
            }
            remember(request.chatId(), alternatives, filters);
            if (alternatives.isEmpty()) {
                return response("marketplace_no_matches", "Mình sẽ cùng bạn chọn hướng phù hợp hơn. Bạn ưu tiên giữ ngân sách, loại xe hay khu vực trước để mình tiếp tục tư vấn?", List.of());
            }
            String explanation = "Với nhu cầu " + describeFilters(filters)
                + ", bạn có thể cân nhắc các lựa chọn đang được đăng bán trên MOTIONX dưới đây. "
                + (differentType ? "Đây là những dòng sản phẩm khác để bạn tham khảo mở rộng; loại xe hoặc điều kiện có thể khác mong muốn ban đầu. " : "Mỗi lựa chọn có một số điểm khác yêu cầu ban đầu, mình ghi rõ để bạn cân nhắc. ")
                + "\n" + String.join("\n", alternatives.stream().map(l -> "- " + l.title() + ": " + money(l.price())
                    + "; " + (differences(l, filters).isEmpty() ? "tham khảo dòng xe và điều kiện trong tin" : String.join("; ", differences(l, filters)))).toList())
                + "\nĐây là giá chào bán; thông tin do người đăng cung cấp. Bạn muốn xem tin hoặc so sánh lựa chọn nào trước?";
            return response("marketplace_alternatives", explanation, cards(alternatives, categories));
        }
        String answer = (compare ? "So sánh các tin phù hợp" : "Mình tìm được các tin đang bán")
            + " theo " + describeFilters(filters) + ":\n" + summaries(candidates)
            + "\nĐây là giá chào bán do người đăng cung cấp, chưa phải giá giao dịch hoặc tổng chi phí lăn bánh."
            + (filters.distance() != null || longestRange ? "\nTầm hoạt động là thông số khai báo, không bảo đảm quãng đường thực tế; cần xác nhận tình trạng pin và điều kiện sử dụng với người bán." : "")
            + "\nBạn muốn xem kỹ tin nào?";
        return response("marketplace_recommendation", answer, cards(candidates, categories));
    }

    private ChatbotResponse detail(String message, List<ListingResponse> selected, Map<Long, String> categories, boolean compare) {
        String answer;
        if (has(message, "bao hanh", "tra gop", "doi tra", "hoan tien", "thanh toan", "dat coc")) {
            answer = "Mình chưa có dữ liệu xác nhận chính sách bảo hành, trả góp hoặc đổi trả riêng cho các tin này. Giá chào bán không bao gồm cam kết đó. Hãy dùng nút Nhắn tin ở trang chi tiết để thống nhất với người bán trước khi giao dịch.";
        } else if (has(message, "sac", "pin", "toc do", "tai trong", "cop")) {
            answer = summaries(selected) + "\nTin đăng chưa có thông số có cấu trúc về thời gian sạc, sức khỏe pin, tốc độ tối đa, tải trọng hoặc dung tích cốp để mình xác nhận. Bạn nên yêu cầu người bán cung cấp thông số hoặc kết quả kiểm tra.";
        } else {
            answer = (compare ? "So sánh theo dữ liệu người đăng cung cấp:\n" : "Thông tin từ tin đăng hiện tại:\n") + summaries(selected);
            for (ListingResponse l : selected) {
                answer += "\n- " + l.title() + ": người đăng " + l.sellerName()
                    + "; " + (l.negotiable() ? "có thể thương lượng" : "chưa ghi nhận cho phép thương lượng")
                    + "; " + (l.exchangeAllowed() || "EXCHANGE".equals(l.listingType()) || "SALE_OR_EXCHANGE".equals(l.listingType())
                        ? "có hỗ trợ trao đổi" : "chưa ghi nhận hỗ trợ trao đổi") + ".";
            }
            answer += "\nGiá trên là giá chào bán, chưa xác nhận tổng phí hoặc tình trạng thực tế. Bạn có thể mở tin để xem ảnh và nhắn người bán.";
        }
        return response(compare ? "marketplace_comparison" : "marketplace_detail", answer, cards(selected, categories));
    }
    private String summaries(List<ListingResponse> selected) {
        return String.join("\n", selected.stream().map(l -> "- " + l.title() + ": " + money(l.price())
            + "; khu vực " + (l.province() == null ? "chưa cập nhật" : l.province())
            + "; năm " + (l.manufactureYear() == null ? "chưa cập nhật" : l.manufactureYear())
            + "; đã đi " + (l.mileageKm() == null ? "chưa cập nhật" : l.mileageKm() + " km")
            + "; tầm hoạt động " + (validRange(l.rangeKm()) ? l.rangeKm() + " km (khai báo)"
                : l.rangeKm() == null ? "chưa cập nhật" : "cần người bán kiểm tra lại thông số")).toList());
    }
    private List<ChatbotRecommendationDto> cards(List<ListingResponse> selected, Map<Long, String> categories) {
        return selected.stream().map(l -> new ChatbotRecommendationDto(l.id(), l.title(), l.publicId().toString(),
            l.price(), null, 1, l.imageUrl(), categories.get(l.categoryId()), "Tin đang bán tại " + l.province(),
            "/listing/" + l.publicId())).toList();
    }
    private boolean matches(ListingResponse l, Filters f, Map<Long, String> categories) {
        if (l.price() == null || l.price().signum() <= 0) return false;
        if (f.budget() != null && !f.budget().matches(l.price())) return false;
        String type = normalize(categories.get(l.categoryId()));
        String title = normalize(l.title());
        if ("oto".equals(f.category()) && !has(type, "o to", "oto")) return false;
        if ("xe may".equals(f.category()) && !(has(type, "xe may") || has(title, "xe may", "scooter"))) return false;
        if ("xe dap".equals(f.category()) && !has(type + " " + title, "xe dap", "bicycle", "ebike")) return false;
        if ("xe tai".equals(f.category()) && !has(type, "xe tai", "xe ben", "xe thuong mai")) return false;
        if ("phu tung".equals(f.category()) && !has(type, "phu tung")) return false;
        if ("khac".equals(f.category()) && !has(type, "phuong tien khac")) return false;
        if (f.category() == null && has(type, "phu tung")) return false;
        if (f.electric() && !("ELECTRIC".equals(l.fuelType()) || has(type, "xe dien") || has(title, "dien"))) return false;
        if (f.exchange() && !(l.exchangeAllowed() || "EXCHANGE".equals(l.listingType()) || "SALE_OR_EXCHANGE".equals(l.listingType()))) return false;
        if (f.province() != null && !provinceKey(l.province()).contains(f.province())) return false;
        return f.distance() == null || !"ELECTRIC".equals(l.fuelType()) || validRange(l.rangeKm()) && l.rangeKm() >= f.distance();
    }
    private BigDecimal budgetGap(BigDecimal price, Budget budget) {
        if (budget == null || budget.matches(price)) return BigDecimal.ZERO;
        if (budget.max() != null && price.compareTo(budget.max()) >= 0) return price.subtract(budget.max());
        return budget.min() == null ? BigDecimal.ZERO : budget.min().subtract(price).abs();
    }

    private List<String> differences(ListingResponse listing, Filters filters) {
        List<String> reasons = new ArrayList<>();
        if (filters.budget() != null && !filters.budget().matches(listing.price())) {
            BigDecimal gap = budgetGap(listing.price(), filters.budget());
            boolean above = filters.budget().max() != null && listing.price().compareTo(filters.budget().max()) >= 0;
            reasons.add(gap.signum() == 0 ? "giá bằng giới hạn, khác điều kiện dưới/trên bạn yêu cầu"
                : (above ? "vượt mức ngân sách " : "thấp hơn khoảng giá yêu cầu ") + money(gap));
        }
        if (filters.province() != null && !provinceKey(listing.province()).contains(filters.province())) {
            reasons.add(listing.province() == null ? "cần xác nhận khu vực" : "khác khu vực: " + listing.province());
        }
        if (filters.distance() != null && "ELECTRIC".equals(listing.fuelType()) && (!validRange(listing.rangeKm()) || listing.rangeKm() < filters.distance())) {
            reasons.add(validRange(listing.rangeKm()) ? "tầm hoạt động khai báo " + listing.rangeKm() + " km, thấp hơn nhu cầu"
                : "cần xác nhận thêm tầm hoạt động phù hợp quãng đường");
        }
        return reasons;
    }

    private List<ListingResponse> namedListings(String message, List<ListingResponse> available) {
        Set<String> generic = new HashSet<>(Set.of("xe", "may", "dien", "dap", "mau", "den", "trang", "xanh", "do", "cu", "moi", "ban", "gia", "o", "to", "nam", "so", "tay", "ga", "lieu", "thong", "tin", "phu", "hop", "nhu", "cau", "tu", "van", "theo", "bieu", "khac", "tham", "khao", "chon", "toi", "dang", "dung", "lam", "ngay", "dinh", "gon", "nhe", "rong", "thanh", "lich"));
        available.stream().map(ListingResponse::province).filter(Objects::nonNull)
            .flatMap(value -> Arrays.stream(normalize(value).split("[^a-z0-9]+"))).forEach(generic::add);
        Set<ListingResponse> matches = new LinkedHashSet<>();
        String[] clauses = has(message, "so sanh") ? message.split("\\s+(?:va|voi)\\s+|[,;&]") : new String[]{message};
        for (String clause : clauses) {
            Map<ListingResponse, Long> scores = new LinkedHashMap<>();
            for (ListingResponse l : available) {
                long score = Arrays.stream(normalize(l.title()).split("[^a-z0-9]+"))
                    .filter(t -> t.length() >= 3 && !generic.contains(t) && !t.matches("\\d{4}"))
                    .distinct().filter(t -> has(clause, t)).count();
                scores.put(l, score);
            }
            long best = scores.values().stream().mapToLong(Long::longValue).max().orElse(0);
            if (best > 0) scores.forEach((l, score) -> { if (score == best) matches.add(l); });
        }
        return List.copyOf(matches);
    }
    private String provinceKey(String value) {
        String text = normalize(value).replaceFirst("^(thanh pho|tinh|tp[.]?)\\s*", "");
        return has(text, "hcm", "sai gon", "ho chi minh") ? "ho chi minh" : text;
    }
    private String category(String text) {
        if (has(text, "phu tung", "phu kien")) return "phu tung";
        if (has(text, "xe tai", "xe ben")) return "xe tai";
        if (has(text, "phuong tien khac", "may xuc")) return "khac";
        if (Pattern.compile("\\bvf\\s*\\d+\\b").matcher(text).find()) return "oto";
        if (has(text, "bmw", "porsche", "mercedes", "tesla", "toyota", "mazda", "kia", "hyundai", "byd")) return "oto";
        if (has(text, "xe dap")) return "xe dap";
        if (has(text, "o to", "oto")) return "oto";
        if (has(text, "xe may", "tay ga")) return "xe may";
        if (has(text, "xe dien")) return "electric";
        return null;
    }
    static Budget budget(String text) { return VietnameseBudgetParser.parse(text); }

    private int selectedOrdinal(String message) {
        Matcher match = Pattern.compile("(?:xe|mau|chiec|tin|cai)\\s+(?:thu\\s+)?(dau tien|dau|nhat|mot|hai|ba|[1-9])\\b").matcher(message);
        if (!match.find()) return 0;
        return switch (match.group(1)) {
            case "dau tien", "dau", "nhat", "mot" -> 1;
            case "hai" -> 2;
            case "ba" -> 3;
            default -> Integer.parseInt(match.group(1));
        };
    }
    private Integer dailyDistance(String text) {
        if (!has(text, "moi ngay", "hang ngay", "ngay", "di lam", "di hoc")) return null;
        Matcher m = DISTANCE.matcher(text);
        return m.find() ? new BigDecimal(m.group(1).replace(',', '.')).setScale(0, java.math.RoundingMode.CEILING).intValue() : null;
    }
    private boolean validRange(Integer km) { return km != null && km > 0 && km <= 2000; }
    private String describeFilters(Filters f) {
        List<String> parts = new ArrayList<>();
        if (f.category() != null) parts.add(switch (f.category()) { case "oto" -> "ô tô"; case "xe may" -> "xe máy"; case "xe dap" -> "xe đạp"; case "xe tai" -> "xe tải, xe ben"; case "phu tung" -> "phụ tùng xe"; case "khac" -> "phương tiện khác"; default -> "xe điện"; });
        if (f.budget() != null) {
            if (f.budget().min() != null) parts.add((f.budget().minExclusive() ? "trên " : "từ ") + money(f.budget().min()));
            if (f.budget().max() != null) parts.add((f.budget().maxExclusive() ? "dưới " : "tối đa ") + money(f.budget().max()));
        }
        if (f.province() != null) parts.add("khu vực " + f.province());
        if (f.exchange()) parts.add("có hỗ trợ trao đổi");
        if (f.distance() != null) parts.add("tầm hoạt động khai báo ít nhất " + f.distance() + " km");
        return parts.isEmpty() ? "giá chào bán tăng dần" : String.join(", ", parts);
    }
    private synchronized Session session(String key) {
        sessions.values().removeIf(s -> s.updated().plus(SESSION_TTL).isBefore(clock.instant()));
        return key == null || key.isBlank() ? null : sessions.get(key);
    }
    private synchronized void remember(String key, List<ListingResponse> selected, Filters filters) {
        if (key == null || key.isBlank() || key.length() > 128) return;
        if (sessions.size() >= 1000 && !sessions.containsKey(key)) sessions.remove(sessions.keySet().iterator().next());
        sessions.put(key, new Session(selected.stream().map(ListingResponse::publicId).toList(), filters, clock.instant()));
    }
    static String normalize(String value) {
        return value == null ? "" : Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
            .toLowerCase(Locale.ROOT).replace('đ', 'd').replaceAll("[–—]", "-").replaceAll("\\s+", " ").trim();
    }
    private static boolean has(String text, String... phrases) {
        return Arrays.stream(phrases).filter(p -> p != null && !p.isBlank())
            .anyMatch(p -> Pattern.compile("(?<![a-z0-9])" + Pattern.quote(p.trim()) + "(?![a-z0-9])").matcher(text).find());
    }
    private static String money(BigDecimal value) {
        return value == null ? "chưa cập nhật giá" : String.format(Locale.forLanguageTag("vi-VN"), "%,.0f VND", value);
    }
    private ChatbotResponse response(String intent, String answer, List<ChatbotRecommendationDto> cards) {
        return new ChatbotResponse(answer, intent, cards);
    }
    record Budget(BigDecimal min, BigDecimal max, boolean minExclusive, boolean maxExclusive) {
        boolean matches(BigDecimal price) {
            return (min == null || (minExclusive ? price.compareTo(min) > 0 : price.compareTo(min) >= 0))
                && (max == null || (maxExclusive ? price.compareTo(max) < 0 : price.compareTo(max) <= 0));
        }
    }
    private record Filters(Budget budget, String category, String province, boolean electric, boolean exchange, Integer distance) {
        static Filters empty() { return new Filters(null, null, null, false, false, null); }
    }
    private record Session(List<UUID> ids, Filters filters, Instant updated) {}
}
