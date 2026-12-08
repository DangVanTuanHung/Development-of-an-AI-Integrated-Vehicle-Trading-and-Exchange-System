package com.ebike.marketplaceModule.service;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.CreateListingRequest;
import com.ebike.marketplaceModule.dto.ListingResponse;
import com.ebike.marketplaceModule.dto.SellerSummaryResponse;
import com.ebike.marketplaceModule.entity.VehicleListing;
import com.ebike.marketplaceModule.repository.VehicleListingRepository;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.multipart.MultipartFile;

@Service
public class MarketplaceListingService {
    private static final java.util.Set<String> LISTING_TYPES = java.util.Set.of("SALE", "EXCHANGE", "SALE_OR_EXCHANGE");
    private static final java.util.Set<String> CONDITIONS = java.util.Set.of("NEW", "LIKE_NEW", "USED", "RESTORED", "DAMAGED");
    private final VehicleListingRepository listingRepository;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;
    private final MarketplaceMediaStorage storage;
    private final long maxImageBytes;

    public MarketplaceListingService(VehicleListingRepository listingRepository, UserRepository userRepository, JdbcTemplate jdbcTemplate,
                                     MarketplaceMediaStorage storage,
                                     @Value("${app.marketplace.storage.max-image-bytes}") long maxImageBytes) {
        this.listingRepository = listingRepository;
        this.userRepository = userRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.storage = storage;
        this.maxImageBytes = maxImageBytes;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> navigationCounts(String username) {
        return jdbcTemplate.queryForMap("""
            with viewer as (select id from ebike_auth.users where username=?),
            unread as (
                select count(*) as total,
                       count(*) filter (where n.type='APPOINTMENT' or n.target_url like '/viewings%') as viewings,
                       count(*) filter (where n.type='EXCHANGE' or n.target_url like '/exchanges%') as exchanges
                from ebike_user.notifications n join viewer v on n.user_id=v.id
                where n.read_at is null
            )
            select
                (select count(*) from marketplace.conversation_members mine
                 join viewer v on mine.user_id=v.id
                 join marketplace.conversation_members other_member on other_member.conversation_id=mine.conversation_id
                    and other_member.user_id<>v.id
                 join marketplace.messages m on m.conversation_id=mine.conversation_id
                 where m.deleted_at is null and m.sender_id<>v.id
                   and m.created_at>coalesce(mine.last_read_at, timestamp with time zone 'epoch')) as "/messages",
                (select count(*) from marketplace.listing_favorites f join viewer v on f.user_id=v.id) as "/favorites",
                (select count(*) from marketplace.vehicle_listings l join viewer v on l.seller_id=v.id
                 where l.status in ('DRAFT','PENDING_REVIEW','REJECTED','SUSPENDED')) as "/my-listings",
                (select count(*) from marketplace.offers o join viewer v on o.seller_id=v.id
                 where o.status in ('PENDING','COUNTERED') and (o.expires_at is null or o.expires_at>now()))
                + (select count(*) from marketplace.transactions t join viewer v on v.id in (t.buyer_id,t.seller_id)
                   where t.status not in ('COMPLETED','CANCELLED','REFUNDED')) as "/deals",
                unread.total as "/notifications", unread.viewings as "/viewings", unread.exchanges as "/exchanges"
            from unread
            """, username);
    }

    public List<ListingResponse> publicListings() {
        return listingRepository.findByStatusOrderByPublishedAtDesc("PUBLISHED").stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<ListingResponse> ownListings(String username) {
        return listingRepository.findBySellerUsernameOrderByCreatedAtDesc(username).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<ListingResponse> sellerListings(Long sellerId) {
        User seller = userRepository.findById(sellerId).filter(user -> Boolean.TRUE.equals(user.getActive()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return listingRepository.findBySellerUsernameOrderByCreatedAtDesc(seller.getUsername()).stream()
            .filter(listing -> "PUBLISHED".equals(listing.getStatus())).map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ListingResponse detail(UUID publicId) {
        return listingRepository.findByPublicId(publicId).map(this::toResponse)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
    }

    @Transactional
    public ListingResponse create(String username, CreateListingRequest request) {
        User seller = userRepository.findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        Integer categoryCount = jdbcTemplate.queryForObject("select count(*) from marketplace.vehicle_categories where id = ? and active", Integer.class, request.categoryId());
        if (categoryCount == null || categoryCount == 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid category");
        validateCatalog(request);
        String listingType = request.listingType().trim().toUpperCase(Locale.ROOT);
        String condition = request.condition().trim().toUpperCase(Locale.ROOT);
        if (!LISTING_TYPES.contains(listingType)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid listing type");
        if (!CONDITIONS.contains(condition)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid condition");

        VehicleListing listing = new VehicleListing();
        listing.setSeller(seller);
        listing.setCategoryId(request.categoryId());
        listing.setBrandId(request.brandId());
        listing.setModelId(request.modelId());
        listing.setTitle(request.title().trim());
        listing.setSlug(slugify(request.title()) + "-" + UUID.randomUUID().toString().substring(0, 8));
        listing.setDescription(request.description().trim());
        listing.setListingType(listingType);
        listing.setCondition(condition);
        listing.setStatus("DRAFT");
        listing.setPrice(request.price());
        listing.setNegotiable(request.negotiable());
        listing.setExchangeAllowed(request.exchangeAllowed());
        listing.setProvince(request.province().trim());
        listing.setDistrict(normalizeOptional(request.district()));
        listing.setAddressText(normalizeOptional(request.addressText()));
        listing = listingRepository.save(listing);
        jdbcTemplate.update("insert into marketplace.listing_price_history(listing_id,actor_id,price) values (?,?,?)",listing.getId(),seller.getId(),listing.getPrice());
        jdbcTemplate.update("""
            insert into marketplace.vehicle_details
              (listing_id, manufacture_year, registration_year, mileage_km, exterior_color, fuel_type,
               transmission, engine_capacity_cc, range_km, seats, owners_count, origin)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, listing.getId(), request.manufactureYear(), request.registrationYear(), request.mileageKm(),
            normalizeOptional(request.exteriorColor()), normalizeEnum(request.fuelType()), normalizeEnum(request.transmission()),
            request.engineCapacityCc(), request.rangeKm(), request.seats(), request.ownersCount(), normalizeOptional(request.origin()));
        return toResponse(listing);
    }

    public List<java.util.Map<String, Object>> categories() {
        return jdbcTemplate.queryForList("select id, name, slug, parent_id as \"parentId\" from marketplace.vehicle_categories where active order by name");
    }

    public List<Map<String, Object>> brands() {
        return jdbcTemplate.queryForList("select id, name, slug from marketplace.vehicle_brands where active order by name");
    }

    public List<Map<String, Object>> models(Long brandId, Long categoryId) {
        return jdbcTemplate.queryForList("select id, name, slug, brand_id as \"brandId\", category_id as \"categoryId\" from marketplace.vehicle_models where active and brand_id=? and category_id=? order by name", brandId, categoryId);
    }

    private void validateCatalog(CreateListingRequest request) {
        if (request.brandId() != null && !Boolean.TRUE.equals(jdbcTemplate.queryForObject(
            "select exists(select 1 from marketplace.vehicle_brands where id=? and active)", Boolean.class, request.brandId()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hãng xe không hợp lệ hoặc đã ngừng sử dụng");
        }
        if (request.modelId() != null && (request.brandId() == null || !Boolean.TRUE.equals(jdbcTemplate.queryForObject(
            "select exists(select 1 from marketplace.vehicle_models where id=? and brand_id=? and category_id=? and active)",
            Boolean.class, request.modelId(), request.brandId(), request.categoryId())))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dòng xe phải thuộc hãng và loại phương tiện đã chọn");
        }
    }

    @Transactional
    public Map<String, Object> toggleFavorite(String username, UUID publicId) {
        return changeFavorite(username, publicId, null);
    }

    @Transactional
    public Map<String, Object> setFavorite(String username, UUID publicId, boolean saved) {
        return changeFavorite(username, publicId, saved);
    }

    private Map<String, Object> changeFavorite(String username, UUID publicId, Boolean requested) {
        User user = userRepository.findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        Map<String, Object> listing = jdbcTemplate.queryForList(
            "select id, status from marketplace.vehicle_listings where public_id=? for update", publicId)
            .stream().findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
        long listingId = ((Number) listing.get("id")).longValue();
        boolean saved = Boolean.TRUE.equals(jdbcTemplate.queryForObject(
            "select exists(select 1 from marketplace.listing_favorites where user_id=? and listing_id=?)",
            Boolean.class, user.getId(), listingId));
        boolean desired = requested == null ? !saved : requested;
        if (desired == saved) return Map.of("saved", saved);
        if (desired && !java.util.Set.of("PUBLISHED", "RESERVED", "SOLD", "EXCHANGED").contains(listing.get("status"))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tin công khai");
        }
        if (desired) {
            jdbcTemplate.update("insert into marketplace.listing_favorites(user_id, listing_id) values (?, ?)", user.getId(), listingId);
        } else {
            jdbcTemplate.update("delete from marketplace.listing_favorites where user_id=? and listing_id=?", user.getId(), listingId);
        }
        jdbcTemplate.update("update marketplace.vehicle_listings set favorite_count=greatest(favorite_count + ?, 0) where id=?",
            desired ? 1 : -1, listingId);
        return Map.of("saved", desired);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> favoriteStatus(String username, UUID publicId) {
        VehicleListing listing = listingRepository.findByPublicId(publicId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
        User user = userRepository.findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        Boolean favorite = jdbcTemplate.queryForObject("select exists(select 1 from marketplace.listing_favorites where user_id=? and listing_id=?)", Boolean.class, user.getId(), listing.getId());
        return Map.of("favorite", Boolean.TRUE.equals(favorite));
    }

    @Transactional(readOnly = true)
    public List<ListingResponse> favoriteListings(String username) {
        User user = userRepository.findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        List<Long> ids = jdbcTemplate.queryForList("select listing_id from marketplace.listing_favorites where user_id=? order by created_at desc", Long.class, user.getId());
        return ids.stream().map(listingRepository::findById).flatMap(java.util.Optional::stream)
            .map(this::toResponse).map(ListingResponse::withoutContactDetails).toList();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> myReports(String username) {
        return jdbcTemplate.queryForList("""
            select r.id, l.public_id as "listingPublicId", l.title as "listingTitle", l.status as "listingStatus",
                r.reason, r.reason as details, r.reason_code as "reasonCode", r.evidence_url as "evidenceUrl",
                r.status, r.resolution, r.resolution_note as "resolutionNote",
                r.created_at as "createdAt", r.resolved_at as "resolvedAt"
            from marketplace.listing_reports r
            join marketplace.vehicle_listings l on l.id = r.listing_id
            join ebike_auth.users u on u.id = r.reporter_id
            where u.username = ?
            order by r.created_at desc, r.id desc
            """, username);
    }

    @Transactional
    public Map<String, Object> report(String username, UUID publicId, Map<String, String> body) {
        VehicleListing listing = listingRepository.findByPublicId(publicId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
        User reporter = userRepository.findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        if (!java.util.Set.of("PUBLISHED", "RESERVED", "SOLD", "EXCHANGED").contains(listing.getStatus())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tin công khai");
        }
        String reasonCode = normalizeOptional(body.get("reasonCode"));
        boolean structured = reasonCode != null || body.containsKey("details");
        if (reasonCode == null && !structured) reasonCode = "OTHER";
        if (reasonCode == null || !java.util.Set.of("WRONG_INFORMATION", "FAKE_LISTING", "DUPLICATE_LISTING",
                "INAPPROPRIATE_CONTENT", "SUSPECTED_FRAUD", "OTHER").contains(reasonCode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Loại báo cáo không hợp lệ");
        }
        String reason = normalizeOptional(body.get(structured ? "details" : "reason"));
        if (structured && (reason == null || reason.length() < 10)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mô tả cần ít nhất 10 ký tự");
        }
        String evidenceUrl = normalizeOptional(body.get("evidenceUrl"));
        if (evidenceUrl != null) {
            try {
                java.net.URI uri = java.net.URI.create(evidenceUrl);
                if (evidenceUrl.length() > 1000 || uri.getHost() == null || uri.getUserInfo() != null
                    || !("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))) {
                    throw new IllegalArgumentException();
                }
            } catch (IllegalArgumentException invalid) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Liên kết bằng chứng không hợp lệ");
            }
        }
        if (reason == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Report reason is required");
        if (reason.length() > 2000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Lý do tối đa 2000 ký tự");
        if (listing.getSeller().getId().equals(reporter.getId())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không báo cáo tin của chính mình");
        List<Long> inserted = jdbcTemplate.queryForList("""
            insert into marketplace.listing_reports(listing_id, reporter_id, reason, reason_code, evidence_url)
            values (?, ?, ?, ?, ?)
            on conflict (listing_id, reporter_id) where status='OPEN' do nothing
            returning id
            """, Long.class, listing.getId(), reporter.getId(), reason, reasonCode, evidenceUrl);
        if (!inserted.isEmpty()) {
            return Map.of("reported", true, "duplicate", false, "reportId", inserted.get(0));
        }
        List<Long> existing = jdbcTemplate.queryForList("""
            select id from marketplace.listing_reports
            where listing_id=? and reporter_id=?
            order by (status='OPEN') desc, id desc
            limit 1
            """, Long.class, listing.getId(), reporter.getId());
        return existing.isEmpty() ? Map.of("reported", true, "duplicate", true)
            : Map.of("reported", true, "duplicate", true, "reportId", existing.get(0));
    }

    @Transactional
    public Map<String, Object> uploadImage(String username, UUID publicId, MultipartFile file) {
        jdbcTemplate.queryForList("select id from marketplace.vehicle_listings where public_id=? for update",publicId);
        VehicleListing listing = listingRepository.findByPublicId(publicId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
        if (!listing.getSeller().getUsername().equals(username))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the listing owner can upload images");
        if (!java.util.Set.of("DRAFT","REJECTED").contains(listing.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Chỉ thêm ảnh khi tin là bản nháp hoặc bị trả lại. Hãy sửa tin trước.");
        Integer mediaCount=jdbcTemplate.queryForObject("select count(*) from marketplace.vehicle_images where listing_id=?",Integer.class,listing.getId());
        if(mediaCount!=null && mediaCount>=12) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Mỗi tin tối đa 12 ảnh/video.");
        if (file == null || file.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image is required");
        if (file.getSize() > maxImageBytes) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Image exceeds 10 MB");
        String mime = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        String extension = switch (mime) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            case "video/mp4" -> ".mp4";
            case "video/webm" -> ".webm";
            default -> throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Only JPEG, PNG, WebP, MP4 and WebM are supported");
        };
        try {
            byte[] bytes = file.getBytes();
            String checksum = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            String objectKey = publicId + "-" + UUID.randomUUID() + extension;
            Boolean hasPrimary = jdbcTemplate.queryForObject("select exists(select 1 from marketplace.vehicle_images where listing_id=? and primary_image)", Boolean.class, listing.getId());
            String publicUrl = storage.save(objectKey, bytes, mime);
            Long imageId = jdbcTemplate.queryForObject("""
                insert into marketplace.vehicle_images(listing_id, object_key, public_url, storage_provider, bucket, mime_type, file_size, checksum_sha256, sort_order, primary_image, moderation_status)
                values (?, ?, ?, ?, ?, ?, ?, ?,
                        (select count(*) from marketplace.vehicle_images where listing_id=?), ?, 'APPROVED') returning id
                """, Long.class, listing.getId(), objectKey, publicUrl, storage.provider(), storage.bucket(), mime, bytes.length, checksum, listing.getId(), !Boolean.TRUE.equals(hasPrimary));
            return Map.of("id", imageId, "url", publicUrl, "mimeType", mime, "size", bytes.length);
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not store image", ex);
        }
    }

    @Transactional
    public ListingResponse publish(String username, UUID publicId) {
        jdbcTemplate.queryForList("select id from marketplace.vehicle_listings where public_id=? for update",publicId);
        VehicleListing listing = listingRepository.findByPublicId(publicId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
        if (!listing.getSeller().getUsername().equals(username)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the listing owner can publish this listing");
        }
        if (!"DRAFT".equals(listing.getStatus()) && !"REJECTED".equals(listing.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Listing is not ready to publish");
        }
        Integer imageCount = jdbcTemplate.queryForObject(
            "select count(*) from marketplace.vehicle_images where listing_id=? and moderation_status='APPROVED'",
            Integer.class,
            listing.getId()
        );
        if (imageCount == null || imageCount == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one approved image is required");
        }
        listing.setStatus("PENDING_REVIEW");
        return toResponse(listingRepository.save(listing));
    }

    @Transactional(readOnly = true)
    public SellerSummaryResponse summaryForSeller(long sellerId, boolean verified) {
        Map<String, Object> counts = jdbcTemplate.queryForMap("""
            select count(*) filter (where status in ('SOLD','EXCHANGED')) as sold_count,
                   count(*) filter (where status in ('PUBLISHED','RESERVED')) as active_count
            from marketplace.vehicle_listings where seller_id = ?
            """, sellerId);
        Map<String, Object> replies = jdbcTemplate.queryForMap("""
            with buyer_threads as (
                select c.id as conversation_id,
                       (select min(m.id) from marketplace.messages m
                        where m.conversation_id = c.id and m.sender_id <> ?
                          and m.message_type <> 'SYSTEM' and m.deleted_at is null) as first_buyer_message_id
                from marketplace.conversations c
                join marketplace.vehicle_listings l on l.id = c.listing_id
                where l.seller_id = ? and c.conversation_type = 'LISTING'
            )
            select count(*) filter (where first_buyer_message_id is not null) as contacted_count,
                   count(*) filter (where first_buyer_message_id is not null and exists (
                       select 1 from marketplace.messages m
                       where m.conversation_id = buyer_threads.conversation_id
                         and m.sender_id = ? and m.id > buyer_threads.first_buyer_message_id
                         and m.deleted_at is null
                   )) as replied_count
            from buyer_threads
            """, sellerId, sellerId, sellerId);
        long contacted = ((Number) replies.get("contacted_count")).longValue();
        long replied = ((Number) replies.get("replied_count")).longValue();
        java.sql.Timestamp lastReply = jdbcTemplate.queryForObject("""
            select max(m.created_at) from marketplace.messages m
            join marketplace.conversations c on c.id = m.conversation_id
            join marketplace.vehicle_listings l on l.id = c.listing_id
            where l.seller_id = ? and c.conversation_type = 'LISTING'
              and m.sender_id = ? and m.deleted_at is null and m.message_type <> 'SYSTEM'
            """, java.sql.Timestamp.class, sellerId, sellerId);
        Map<String, Object> ratings = jdbcTemplate.queryForMap("""
            select count(*) as review_count, avg(rating) as average_rating
            from marketplace.seller_reviews where seller_id = ? and status = 'VISIBLE'
            """, sellerId);
        return new SellerSummaryResponse(
            verified,
            ((Number) counts.get("sold_count")).longValue(),
            ((Number) counts.get("active_count")).longValue(),
            contacted == 0 ? null : (int) Math.round(replied * 100.0 / contacted),
            contacted,
            lastReply == null ? null : lastReply.toInstant(),
            ratings.get("average_rating") == null ? null : ((Number) ratings.get("average_rating")).doubleValue(),
            ((Number) ratings.get("review_count")).longValue()
        );
    }

    @Transactional(readOnly = true)
    public ListingResponse visibleDetail(UUID id, org.springframework.security.core.Authentication auth) {
        VehicleListing listing = listingRepository.findByPublicId(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        boolean owner = auth != null && listing.getSeller().getUsername().equals(auth.getName());
        boolean staff = auth != null && auth.getAuthorities().stream().anyMatch(a -> java.util.Set.of("ROLE_ADMIN","ROLE_MANAGER").contains(a.getAuthority()));
        if (!java.util.Set.of("PUBLISHED","RESERVED","SOLD","EXCHANGED").contains(listing.getStatus()) && !owner && !staff)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Tin chưa được công khai");
        return toResponse(listing);
    }

    @Transactional
    public ListingResponse edit(String username, UUID id, CreateListingRequest request) {
        jdbcTemplate.queryForList("select id from marketplace.vehicle_listings where public_id=? for update",id);
        VehicleListing listing = listingRepository.findByPublicId(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!listing.getSeller().getUsername().equals(username)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (!java.util.Set.of("DRAFT","REJECTED","PUBLISHED","PENDING_REVIEW").contains(listing.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Không thể sửa tin ở trạng thái này");
        if (!LISTING_TYPES.contains(request.listingType()) || !CONDITIONS.contains(request.condition()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Thông tin xe không hợp lệ");
        Integer count=jdbcTemplate.queryForObject("select count(*) from marketplace.vehicle_categories where id=? and active",Integer.class,request.categoryId());
        if(count==null || count==0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Danh mục không hợp lệ");
        validateCatalog(request);
        if (listing.getPrice().compareTo(request.price()) != 0) {
            jdbcTemplate.update("insert into marketplace.listing_price_history(listing_id,actor_id,previous_price,price) values (?,?,?,?)",listing.getId(),listing.getSeller().getId(),listing.getPrice(),request.price());
        }
        listing.setTitle(request.title().trim()); listing.setDescription(request.description().trim());
        listing.setCategoryId(request.categoryId()); listing.setBrandId(request.brandId());
        listing.setModelId(request.modelId());
        listing.setPrice(request.price()); listing.setCondition(request.condition()); listing.setListingType(request.listingType());
        listing.setProvince(request.province().trim()); listing.setDistrict(normalizeOptional(request.district()));
        listing.setAddressText(normalizeOptional(request.addressText()));
        listing.setNegotiable(request.negotiable()); listing.setExchangeAllowed(request.exchangeAllowed());
        listing.setStatus("DRAFT");
        jdbcTemplate.update("""
            update marketplace.vehicle_details set manufacture_year=?,registration_year=?,mileage_km=?,exterior_color=?,fuel_type=?,transmission=?,
            engine_capacity_cc=?,range_km=?,seats=?,owners_count=?,origin=? where listing_id=?
            """,request.manufactureYear(),request.registrationYear(),request.mileageKm(),normalizeOptional(request.exteriorColor()),
            normalizeEnum(request.fuelType()),normalizeEnum(request.transmission()),request.engineCapacityCc(),request.rangeKm(),
            request.seats(),request.ownersCount(),normalizeOptional(request.origin()),listing.getId());
        return toResponse(listingRepository.save(listing));
    }

    @Transactional
    public ListingResponse removeImage(String username, UUID id, String url) {
        jdbcTemplate.queryForList("select id from marketplace.vehicle_listings where public_id=? for update",id);
        VehicleListing listing=listingRepository.findByPublicId(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if(!listing.getSeller().getUsername().equals(username)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if(!java.util.Set.of("DRAFT","REJECTED","PUBLISHED","PENDING_REVIEW").contains(listing.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Không thể sửa ảnh ở trạng thái này");
        int removed=jdbcTemplate.update("delete from marketplace.vehicle_images where listing_id=? and public_url=?",listing.getId(),url);
        if(removed==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Ảnh không thuộc tin này");
        listing.setStatus("DRAFT");
        return toResponse(listingRepository.save(listing));
    }

    @Transactional
    public ListingResponse withdraw(String username, UUID id) {
        jdbcTemplate.queryForList("select id from marketplace.vehicle_listings where public_id=? for update",id);
        VehicleListing listing=listingRepository.findByPublicId(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if(!listing.getSeller().getUsername().equals(username)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if(!java.util.Set.of("DRAFT","REJECTED","PUBLISHED","PENDING_REVIEW").contains(listing.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Không thể gỡ tin ở trạng thái này");
        listing.setStatus("ARCHIVED");
        return toResponse(listingRepository.save(listing));
    }

    private ListingResponse toResponse(VehicleListing listing) {
        User seller = listing.getSeller();
        String sellerName = ((seller.getFirstName() == null ? "" : seller.getFirstName()) + " " + (seller.getLastName() == null ? "" : seller.getLastName())).trim();
        if (sellerName.isBlank()) sellerName = seller.getUsername();
        List<String> images = jdbcTemplate.queryForList("select public_url from marketplace.vehicle_images where listing_id=? and moderation_status='APPROVED' order by primary_image desc, sort_order", String.class, listing.getId());
        String imageUrl = images.isEmpty() ? null : images.get(0);
        Map<String, Object> details = jdbcTemplate.query("select manufacture_year, registration_year, mileage_km, exterior_color, fuel_type::text, transmission::text, engine_capacity_cc, range_km, seats, owners_count, origin from marketplace.vehicle_details where listing_id=?", rs -> {
            if (!rs.next()) return Map.of();
            Map<String, Object> row = new java.util.HashMap<>();
            String[] names = {"manufacture_year", "registration_year", "mileage_km", "exterior_color", "fuel_type", "transmission", "engine_capacity_cc", "range_km", "seats", "owners_count", "origin"};
            for (String name : names) row.put(name, rs.getObject(name));
            return row;
        }, listing.getId());
        return new ListingResponse(listing.getId(), listing.getPublicId(), seller.getId(), sellerName, seller.getPhoneNumber(), listing.getCategoryId(), listing.getBrandId(), listing.getTitle(), listing.getSlug(), listing.getDescription(), listing.getListingType(), listing.getCondition(), listing.getStatus(), listing.getPrice(), listing.isNegotiable(), listing.isExchangeAllowed(), listing.getProvince(), listing.getDistrict(), listing.getAddressText(), imageUrl, images,
            integerValue(details.get("manufacture_year")), integerValue(details.get("registration_year")), integerValue(details.get("mileage_km")), (String) details.get("exterior_color"), (String) details.get("fuel_type"), (String) details.get("transmission"), integerValue(details.get("engine_capacity_cc")), integerValue(details.get("range_km")), integerValue(details.get("seats")), integerValue(details.get("owners_count")), (String) details.get("origin"),
            listing.getViewCount(), listing.getFavoriteCount(), listing.getPublishedAt(), listing.getCreatedAt(),
            jdbcTemplate.query("select note from marketplace.listing_moderations where listing_id=? and reason_code is distinct from 'USER_REPORT' order by id desc limit 1", rs -> rs.next() ? rs.getString(1) : null, listing.getId()),
            Boolean.TRUE.equals(seller.getVerified()), listing.getModelId(),
            listing.getBrandId() == null ? null : jdbcTemplate.query("select name from marketplace.vehicle_brands where id=?", rs -> rs.next() ? rs.getString(1) : null, listing.getBrandId()),
            listing.getModelId() == null ? null : jdbcTemplate.query("select name from marketplace.vehicle_models where id=?", rs -> rs.next() ? rs.getString(1) : null, listing.getModelId()));
    }

    private String slugify(String value) {
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return normalized.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    }
    private String normalizeOptional(String value) { return value == null || value.isBlank() ? null : value.trim(); }
    private String normalizeEnum(String value) { return value == null || value.isBlank() ? null : value.trim().toUpperCase(Locale.ROOT); }
    private Integer integerValue(Object value) { return value instanceof Number number ? number.intValue() : null; }
}
