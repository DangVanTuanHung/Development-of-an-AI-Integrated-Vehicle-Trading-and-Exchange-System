package com.ebike.supportModule.service;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.supportModule.dto.*;
import com.ebike.supportModule.entity.SupportTicket;
import com.ebike.supportModule.repository.SupportTicketRepository;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SupportTicketService {
    private static final Set<String> STATUSES = Set.of("OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED");
    private static final Set<String> PRIORITIES = Set.of("LOW", "NORMAL", "HIGH", "URGENT");
    private static final Map<String, Set<String>> NEXT = Map.of(
        "OPEN", Set.of("IN_PROGRESS"),
        "IN_PROGRESS", Set.of("WAITING_CUSTOMER", "RESOLVED"),
        "WAITING_CUSTOMER", Set.of("IN_PROGRESS"),
        "RESOLVED", Set.of("CLOSED", "IN_PROGRESS"),
        "CLOSED", Set.of("IN_PROGRESS")
    );
    private final SupportTicketRepository repository;
    private final UserRepository users;
    private final JdbcTemplate jdbc;

    public SupportTicketService(SupportTicketRepository repository, UserRepository users, JdbcTemplate jdbc) {
        this.repository = repository;
        this.users = users;
        this.jdbc = jdbc;
    }

    @Transactional
    public SupportTicketResponse create(SupportTicketCreateRequest request, Authentication auth) {
        require(request.requesterName(), "Họ tên");
        require(request.requesterEmail(), "Email");
        require(request.subject(), "Chủ đề");
        require(request.message(), "Nội dung");
        if (!request.requesterEmail().matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email không hợp lệ");
        SupportTicket ticket = new SupportTicket();
        ticket.setTicketCode("MX-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyMMdd")) + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        ticket.setRequesterName(request.requesterName().trim());
        ticket.setRequesterEmail(request.requesterEmail().trim().toLowerCase());
        ticket.setCategory(clean(request.category(), "GENERAL").toUpperCase());
        ticket.setSubject(request.subject().trim());
        ticket.setMessage(request.message().trim());
        ticket.setStatus("OPEN");
        ticket.setPriority("NORMAL");
        User requester = currentUser(auth).orElse(null);
        if (request.listingPublicId() != null && !request.listingPublicId().isBlank()) {
            UUID listingId;
            try { listingId = UUID.fromString(request.listingPublicId().trim()); }
            catch (IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã tin xe không hợp lệ"); }
            List<Map<String, Object>> listings = jdbc.queryForList("select status,seller_id from marketplace.vehicle_listings where public_id=?", listingId);
            if (listings.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không tìm thấy tin xe");
            Map<String, Object> listing = listings.get(0);
            if (!"PUBLISHED".equals(listing.get("status")) && (requester == null || !requester.getId().equals(((Number) listing.get("seller_id")).longValue())))
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tin xe này không thể liên kết với yêu cầu của bạn");
            ticket.setListingPublicId(listingId);
        }
        if (requester != null) ticket.setUser(requester);
        ticket = repository.saveAndFlush(ticket);
        event(ticket, "Khách hàng", null, "OPEN", null, true);
        notifyStaff(ticket.getId(), "Yêu cầu hỗ trợ mới", ticket.getTicketCode() + ": " + ticket.getSubject());
        return map(ticket, false);
    }

    public List<SupportTicketResponse> mine(Authentication auth) {
        User user = currentUser(auth).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return repository.findByUserIdOrderByCreatedAtDesc(user.getId()).stream().map(t -> map(t, true)).toList();
    }

    @Transactional(readOnly = true)
    public List<SupportTicketResponse> all(String status, String priority, String search) {
        String queueStatus = status == null ? "" : status.trim().toUpperCase(java.util.Locale.ROOT);
        String queuePriority = priority == null ? "" : priority.trim().toUpperCase(java.util.Locale.ROOT);
        String keywords = search == null ? "" : search.trim().toLowerCase(java.util.Locale.ROOT);
        return repository.findQueue(queueStatus, queuePriority, keywords).stream()
            .map(ticket -> map(ticket, false))
            .toList();
    }

    @Transactional
    public SupportTicketResponse update(Long id, SupportTicketUpdateRequest request, Authentication auth) {
        jdbc.queryForList("select id from ebike_support.support_tickets where id=? for update", id);
        SupportTicket ticket = repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu"));
        String previous = ticket.getStatus();
        String next = request.status() == null ? previous : request.status().trim().toUpperCase();
        if (!STATUSES.contains(next)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trạng thái không hợp lệ");
        if (!previous.equals(next) && !NEXT.get(previous).contains(next))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chuyển trạng thái không hợp lệ; hãy xử lý theo từng bước");
        if (request.priority() != null) {
            String priority = request.priority().trim().toUpperCase();
            if (!PRIORITIES.contains(priority)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mức ưu tiên không hợp lệ");
            ticket.setPriority(priority);
        }
        String staffNote = trim(request.staffNote());
        String reply = trim(request.customerReply());
        String resolution = trim(request.resolutionNote());
        if (resolution != null && !resolution.isBlank() && !Set.of("RESOLVED", "CLOSED").contains(next))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chỉ ghi kết quả khi giải quyết hoặc đóng yêu cầu");
        if (!previous.equals(next) && Set.of("RESOLVED", "CLOSED").contains(next) && (resolution == null || resolution.length() < 10)
            && (ticket.getResolutionNote() == null || ticket.getResolutionNote().length() < 10))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cần ghi rõ kết quả xử lý (ít nhất 10 ký tự)");
        if (!previous.equals(next) && "WAITING_CUSTOMER".equals(next) && (reply == null || reply.length() < 10))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cần nêu thông tin khách hàng phải bổ sung (ít nhất 10 ký tự)");
        if (reply != null && reply.length() > 5000 || staffNote != null && staffNote.length() > 5000 || resolution != null && resolution.length() > 5000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nội dung tối đa 5000 ký tự");
        if (request.staffNote() != null) ticket.setStaffNote(staffNote);
        if (reply != null && !reply.isBlank()) ticket.setCustomerReply(reply);
        if (resolution != null && !resolution.isBlank()) ticket.setResolutionNote(resolution);
        if (request.assignedTo() != null && !request.assignedTo().isBlank()) ticket.setAssignedTo(request.assignedTo().trim());
        else if (ticket.getAssignedTo() == null || ticket.getAssignedTo().isBlank()) ticket.setAssignedTo(auth.getName());
        ticket.setStatus(next);
        if ("IN_PROGRESS".equals(next) && !previous.equals(next)) {
            ticket.setCustomerReply(null);
            ticket.setResolutionNote(null);
        }
        if ("RESOLVED".equals(next) && !previous.equals(next)) ticket.setResolvedAt(LocalDateTime.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS));
        else if (!Set.of("RESOLVED", "CLOSED").contains(next)) ticket.setResolvedAt(null);
        ticket = repository.saveAndFlush(ticket);
        String note = resolution != null && !resolution.isBlank() ? resolution : reply != null && !reply.isBlank() ? reply : staffNote;
        boolean visible = note != null && (resolution != null && !resolution.isBlank() || reply != null && !reply.isBlank());
        if (!previous.equals(next) || note != null) event(ticket, auth.getName(), previous, next, note, visible);
        if (ticket.getUser() != null && (visible || !previous.equals(next))) {
            jdbc.queryForList("select marketplace.notify(?, 'Cập nhật hỗ trợ', ?, ?, true)",
                ticket.getUser().getId(), ticket.getTicketCode() + ": " + next, "/support?ticket=" + ticket.getId());
        }
        return map(ticket, false);
    }

    @Transactional
    public SupportTicketResponse reply(Long id, CustomerTicketReplyRequest request, Authentication auth) {
        User user = currentUser(auth).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        jdbc.queryForList("select id from ebike_support.support_tickets where id=? for update", id);
        SupportTicket ticket = repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu"));
        if (ticket.getUser() == null || !ticket.getUser().getId().equals(user.getId()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không sở hữu yêu cầu này");
        String message = trim(request.message());
        if (message == null || message.length() < 10 || message.length() > 5000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nội dung bổ sung cần từ 10 đến 5000 ký tự");
        String previous = ticket.getStatus();
        if (!"WAITING_CUSTOMER".equals(previous))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Yêu cầu đang được nhân sự xử lý");
        ticket.setStatus("IN_PROGRESS");
        ticket.setCustomerReply(null);
        ticket.setResolutionNote(null);
        ticket.setResolvedAt(null);
        ticket = repository.saveAndFlush(ticket);
        event(ticket, user.getUsername(), previous, "IN_PROGRESS", message, true);
        notifyStaff(ticket.getId(), "Thông tin hỗ trợ bổ sung", ticket.getTicketCode());
        return map(ticket, true);
    }

    private void notifyStaff(long ticketId, String title, String message) {
        jdbc.queryForList("""
            select marketplace.notify(staff.user_id, ?, ?, staff.destination || ?, false)
            from (
                select ur.user_id, case when bool_or(r.name='ADMIN') then '/admin/support?ticket='
                    else '/manager/support?ticket=' end as destination
                from ebike_auth.user_roles ur join ebike_auth.roles r on r.id=ur.role_id
                where r.name in ('ADMIN','MANAGER')
                group by ur.user_id
            ) staff
            """, title, message, Long.toString(ticketId));
    }

    private void event(SupportTicket ticket, String actor, String from, String to, String note, boolean publicNote) {
        jdbc.update("insert into ebike_support.support_ticket_events(ticket_id,actor,from_status,to_status,note,customer_visible) values (?,?,?,?,?,?)",
            ticket.getId(), actor, from, to, note, publicNote);
    }

    private SupportTicketResponse map(SupportTicket ticket, boolean customer) {
        String title = null;
        String listingStatus = null;
        String imageUrl = null;
        if (ticket.getListingPublicId() != null) {
            List<Map<String, Object>> listing = jdbc.queryForList("""
                select l.title,l.status, (select i.public_url from marketplace.vehicle_images i where i.listing_id=l.id and i.moderation_status='APPROVED'
                order by i.primary_image desc,i.sort_order limit 1) as image_url
                from marketplace.vehicle_listings l where l.public_id=?
                """, ticket.getListingPublicId());
            if (!listing.isEmpty() && (!customer || Set.of("PUBLISHED","RESERVED","SOLD","EXCHANGED").contains(listing.get(0).get("status")))) {
                title = (String) listing.get(0).get("title");
                listingStatus = (String) listing.get(0).get("status");
                imageUrl = (String) listing.get(0).get("image_url");
            }
        }
        List<SupportTicketEventResponse> history = jdbc.query("""
            select actor,from_status,to_status,note,customer_visible,created_at
            from ebike_support.support_ticket_events where ticket_id=? order by created_at,id
            """, (rs, row) -> new SupportTicketEventResponse(
                customer && !rs.getBoolean("customer_visible") ? "Nhân sự" : rs.getString("actor"),
                rs.getString("from_status"), rs.getString("to_status"),
                customer && !rs.getBoolean("customer_visible") ? null : rs.getString("note"),
                rs.getTimestamp("created_at").toLocalDateTime()), ticket.getId());
        return new SupportTicketResponse(ticket.getId(), ticket.getTicketCode(), ticket.getRequesterName(), ticket.getRequesterEmail(),
            ticket.getCategory(), ticket.getSubject(), ticket.getMessage(), ticket.getStatus(), ticket.getPriority(),
            customer ? null : ticket.getStaffNote(), ticket.getCustomerReply(), ticket.getResolutionNote(), customer ? null : ticket.getAssignedTo(),
            ticket.getListingPublicId() == null ? null : ticket.getListingPublicId().toString(), title, listingStatus, imageUrl,
            ticket.getCreatedAt(), ticket.getUpdatedAt(), ticket.getResolvedAt(), history);
    }

    private java.util.Optional<User> currentUser(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) return java.util.Optional.empty();
        return users.findByUsername(auth.getName()).or(() -> users.findByEmail(auth.getName()));
    }
    private void require(String value, String name) {
        if (value == null || value.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, name + " là bắt buộc");
    }
    private String clean(String value, String fallback) { return value == null || value.isBlank() ? fallback : value.trim(); }
    private String trim(String value) { return value == null ? null : value.trim(); }
}
