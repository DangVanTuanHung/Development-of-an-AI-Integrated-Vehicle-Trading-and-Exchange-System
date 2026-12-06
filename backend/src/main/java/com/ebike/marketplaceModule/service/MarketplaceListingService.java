package com.ebike.marketplaceModule.service;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.CreateListingRequest;
import com.ebike.marketplaceModule.dto.ListingResponse;
import com.ebike.marketplaceModule.dto.ListingReportRequest;
import com.ebike.marketplaceModule.dto.SellerSummaryResponse;
import com.ebike.marketplaceModule.entity.VehicleListing;
import com.ebike.marketplaceModule.repository.VehicleListingRepository;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashMap;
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

    public Map<String, Object> navigationCounts(String username) {
        return jdbcTemplate.queryForMap("""
            with viewer as (select id from ebike_auth.users where username=?),
            unread as (
                select count(*) as total,
                       count(*) filter (where n.type='APPOINTMENT') as viewings,
                       count(*) filter (where n.type='EXCHANGE') as exchanges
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
        return readListings("where l.status=? order by l.published_at desc", "PUBLISHED");
    }

    public List<ListingResponse> ownListings(String username) {
        return readListings("where u.username=? order by l.created_at desc", username);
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
        validateCatalogSelection(request, null);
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

    @Transactional(readOnly = true)
    public List<java.util.Map<String, Object>> brands() {
        return jdbcTemplate.queryForList("select id, name, slug from marketplace.vehicle_brands where active order by name");
    }

    @Transactional(readOnly = true)
    public List<java.util.Map<String, Object>> models() {
        return jdbcTemplate.queryForList("""
            select m.id, m.name, m.slug, m.brand_id as "brandId", m.category_id as "categoryId"
            from marketplace.vehicle_models m
            join marketplace.vehicle_brands b on b.id = m.brand_id and b.active
            join marketplace.vehicle_categories c on c.id = m.category_id and c.active
            where m.active order by m.name
            """);
    }

    private void validateCatalogSelection(CreateListingRequest request, VehicleListing existing) {
        if (request.brandId() != null) {
            Integer validBrand = jdbcTemplate.queryForObject(
                "select count(*) from marketplace.vehicle_brands where id = ? and active", Integer.class, request.brandId());
            if ((validBrand == null || validBrand == 0) && (existing == null || !request.brandId().equals(existing.getBrandId())))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hãng xe không hợp lệ");
        }
        if (request.modelId() == null) return;
        if (request.brandId() == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chọn hãng xe trước khi chọn dòng xe");
        Integer validModel = jdbcTemplate.queryForObject("""
            select count(*) from marketplace.vehicle_models
            where id = ? and brand_id = ? and category_id = ? and active
            """, Integer.class, request.modelId(), request.brandId(), request.categoryId());
        boolean unchanged = existing != null && request.modelId().equals(existing.getModelId())
            && request.brandId().equals(existing.getBrandId()) && request.categoryId().equals(existing.getCategoryId());
        if ((validModel == null || validModel == 0) && !unchanged)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dòng xe không thuộc hãng và loại phương tiện đã chọn");
    }

    @Transactional
    public Map<String, Object> toggleFavorite(String username, UUID publicId) {
        VehicleListing listing = listingRepository.findByPublicId(publicId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
        User user = userRepository.findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        Integer count = jdbcTemplate.queryForObject("select count(*) from marketplace.listing_favorites where user_id=? and listing_id=?", Integer.class, user.getId(), listing.getId());
        boolean saved;
        if (count != null && count > 0) {
            jdbcTemplate.update("delete from marketplace.listing_favorites where user_id=? and listing_id=?", user.getId(), listing.getId());
            jdbcTemplate.update("update marketplace.vehicle_listings set favorite_count=greatest(favorite_count-1, 0) where id=?", listing.getId());
            saved = false;
        } else {
            jdbcTemplate.update("insert into marketplace.listing_favorites(user_id, listing_id) values (?, ?)", user.getId(), listing.getId());
            jdbcTemplate.update("update marketplace.vehicle_listings set favorite_count=favorite_count+1 where id=?", listing.getId());
            saved = true;
        }
        return Map.of("saved", saved);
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

    public List<ListingResponse> favoriteListings(String username) {
        Long userId = jdbcTemplate.query("select id from ebike_auth.users where username=?",
            rs -> rs.next() ? rs.getLong(1) : null, username);
        if (userId == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found");
        return readListings("""
            join marketplace.listing_favorites f on f.listing_id=l.id
            where f.user_id=? order by f.created_at desc
            """, userId);
    }

    @Transactional
    public Map<String, Object> report(String username, UUID publicId, ListingReportRequest body) {
        VehicleListing listing = listingRepository.findByPublicId(publicId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
        User reporter = userRepository.findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        if (!java.util.Set.of("PUBLISHED", "RESERVED", "SOLD", "EXCHANGED").contains(listing.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tin đăng không còn công khai để báo cáo");
        if (listing.getSeller().getId().equals(reporter.getId())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không báo cáo tin của chính mình");
        String code = body.reasonCode().trim();
        if (!java.util.Set.of("WRONG_INFORMATION", "FAKE_LISTING", "DUPLICATE_LISTING", "INAPPROPRIATE_CONTENT", "SUSPECTED_FRAUD", "OTHER").contains(code))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Loại vi phạm không hợp lệ");
        String details = body.details().trim();
        if (details.length() < 10 || details.length() > 2000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mô tả cần từ 10 đến 2000 ký tự");
        String evidenceUrl = normalizeOptional(body.evidenceUrl());
        if (evidenceUrl != null) {
            if (evidenceUrl.length() > 1000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Đường dẫn chứng cứ quá dài");
            try {
                java.net.URI uri = new java.net.URI(evidenceUrl);
                if (!java.util.Set.of("http", "https").contains(uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT)) || uri.getHost() == null || uri.getUserInfo() != null)
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chứng cứ cần là đường dẫn http hoặc https hợp lệ");
            } catch (java.net.URISyntaxException invalid) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Đường dẫn chứng cứ không hợp lệ");
            }
        }
        List<Long> inserted = jdbcTemplate.query("""
            insert into marketplace.listing_reports(listing_id, reporter_id, reason_code, reason, evidence_url)
            values (?, ?, ?, ?, ?)
            on conflict (listing_id, reporter_id) where status='OPEN' do nothing returning id
            """, (rs, row) -> rs.getLong(1), listing.getId(), reporter.getId(), code, details, evidenceUrl);
        if (inserted.isEmpty()) {
            List<Long> current = jdbcTemplate.queryForList("select id from marketplace.listing_reports where listing_id=? and reporter_id=? and status='OPEN'", Long.class, listing.getId(), reporter.getId());
            if (current.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT, "Báo cáo vừa được xử lý. Vui lòng tải lại.");
            return Map.of("reported", false, "duplicate", true, "reportId", current.get(0));
        }
        jdbcTemplate.update("""
            insert into ebike_user.notifications(user_id,type,title,message,target_url,created_at)
            select distinct u.id,'REPORT','Báo cáo tin đăng mới',?,
                   case when exists(select 1 from ebike_auth.user_roles ar join ebike_auth.roles staff_role on staff_role.id=ar.role_id
                                    where ar.user_id=u.id and staff_role.name='ADMIN') then '/admin/reports' else '/manager/reports' end,
                   now() at time zone 'Asia/Ho_Chi_Minh'
            from ebike_auth.users u join ebike_auth.user_roles ur on ur.user_id=u.id
            join ebike_auth.roles r on r.id=ur.role_id
            where r.name in ('ADMIN','MANAGER') and u.is_active=true and u.id not in (?,?)
            """, "Tin \"" + listing.getTitle() + "\" vừa được báo cáo.", reporter.getId(), listing.getSeller().getId());
        return Map.of("reported", true, "duplicate", false, "reportId", inserted.get(0));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> myReports(String username) {
        User reporter = userRepository.findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        return jdbcTemplate.queryForList("""
            select r.id, l.public_id as "listingPublicId", l.title as "listingTitle", l.status as "listingStatus",
                   r.reason_code as "reasonCode", r.reason as details, r.evidence_url as "evidenceUrl",
                   r.status, r.resolution, r.resolution_note as "resolutionNote",
                   r.created_at as "createdAt", r.resolved_at as "resolvedAt"
            from marketplace.listing_reports r
            join marketplace.vehicle_listings l on l.id = r.listing_id
            where r.reporter_id = ? order by r.created_at desc
            """, reporter.getId());
    }

    @Transactional
    public Map<String, Object> uploadImage(String username, UUID publicId, MultipartFile file) {
        VehicleListing listing = listingRepository.findByPublicId(publicId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found"));
        if (!listing.getSeller().getUsername().equals(username))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the listing owner can upload images");
        if (!java.util.Set.of("DRAFT","REJECTED").contains(listing.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Chỉ thêm ảnh khi tin là bản nháp hoặc bị trả lại. Hãy sửa tin trước.");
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
            String publicUrl = storage.save(objectKey, bytes, mime);
            Boolean hasPrimary = jdbcTemplate.queryForObject("select exists(select 1 from marketplace.vehicle_images where listing_id=? and primary_image)", Boolean.class, listing.getId());
            Long imageId = jdbcTemplate.queryForObject("""
                insert into marketplace.vehicle_images(listing_id, object_key, public_url, storage_provider, bucket, mime_type, file_size, checksum_sha256, sort_order, primary_image, moderation_status)
                values (?, ?, ?, ?, ?, ?, ?, ?,
                        (select count(*) from marketplace.vehicle_images where listing_id=?), ?, 'APPROVED') returning id
                """, Long.class, listing.getId(), objectKey, publicUrl, storage.provider(), storage.bucket(), mime,
                bytes.length, checksum, listing.getId(), !Boolean.TRUE.equals(hasPrimary));
            return Map.of("id", imageId, "url", publicUrl, "mimeType", mime, "size", bytes.length);
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not store image", ex);
        }
    }

    @Transactional
    public ListingResponse publish(String username, UUID publicId) {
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
    public ListingResponse visibleDetail(UUID id, org.springframework.security.core.Authentication auth) {
        return toResponse(visibleListing(id, auth));
    }

    @Transactional(readOnly = true)
    public SellerSummaryResponse sellerSummary(UUID id, org.springframework.security.core.Authentication auth) {
        VehicleListing listing = visibleListing(id, auth);
        return summaryForSeller(listing.getSeller().getId(), Boolean.TRUE.equals(listing.getSeller().getVerified()));
    }

    @Transactional(readOnly = true)
    public SellerSummaryResponse summaryForSeller(long sellerId, boolean verified) {
        Map<String, Object> counts = jdbcTemplate.queryForMap("""
            select count(*) filter (where status = 'SOLD') as sold_count,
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
              and m.sender_id = ? and m.deleted_at is null
            """, java.sql.Timestamp.class, sellerId, sellerId);
        Map<String, Object> ratings = jdbcTemplate.queryForMap("""
            select count(*) as review_count, avg(rating) as average_rating
            from marketplace.seller_reviews where seller_id = ?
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

    private VehicleListing visibleListing(UUID id, org.springframework.security.core.Authentication auth) {
        VehicleListing listing = listingRepository.findByPublicId(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        boolean owner = auth != null && listing.getSeller().getUsername().equals(auth.getName());
        boolean staff = auth != null && auth.getAuthorities().stream().anyMatch(a -> java.util.Set.of("ROLE_ADMIN","ROLE_MANAGER").contains(a.getAuthority()));
        if (!java.util.Set.of("PUBLISHED","RESERVED","SOLD","EXCHANGED").contains(listing.getStatus()) && !owner && !staff)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Tin chưa được công khai");
        return listing;
    }

    @Transactional
    public ListingResponse edit(String username, UUID id, CreateListingRequest request) {
        VehicleListing listing = listingRepository.findByPublicId(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!listing.getSeller().getUsername().equals(username)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (!java.util.Set.of("DRAFT","REJECTED","PUBLISHED","PENDING_REVIEW").contains(listing.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Không thể sửa tin ở trạng thái này");
        if (!LISTING_TYPES.contains(request.listingType()) || !CONDITIONS.contains(request.condition()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Thông tin xe không hợp lệ");
        Integer count=jdbcTemplate.queryForObject("select count(*) from marketplace.vehicle_categories where id=? and active",Integer.class,request.categoryId());
        if((count==null || count==0) && !request.categoryId().equals(listing.getCategoryId()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Danh mục không hợp lệ");
        validateCatalogSelection(request, listing);
        listing.setTitle(request.title().trim()); listing.setDescription(request.description().trim());
        listing.setCategoryId(request.categoryId()); listing.setBrandId(request.brandId()); listing.setModelId(request.modelId());
        listing.setPrice(request.price()); listing.setCondition(request.condition()); listing.setListingType(request.listingType());
        listing.setProvince(request.province().trim()); listing.setDistrict(normalizeOptional(request.district()));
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
        VehicleListing listing=listingRepository.findByPublicId(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if(!listing.getSeller().getUsername().equals(username)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if(!java.util.Set.of("DRAFT","REJECTED","PUBLISHED","PENDING_REVIEW").contains(listing.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Không thể gỡ tin ở trạng thái này");
        listing.setStatus("ARCHIVED");
        return toResponse(listingRepository.save(listing));
    }

    private ListingResponse toResponse(VehicleListing listing) {
        List<String> images = jdbcTemplate.queryForList("select public_url from marketplace.vehicle_images where listing_id=? and moderation_status='APPROVED' order by primary_image desc, sort_order", String.class, listing.getId());
        Map<String, Object> details = jdbcTemplate.query(
            "select manufacture_year, registration_year, mileage_km, exterior_color, fuel_type::text, transmission::text, engine_capacity_cc, range_km, seats, owners_count, origin from marketplace.vehicle_details where listing_id=?",
            rs -> rs.next() ? readDetails(rs) : Map.of(), listing.getId());
        String note = jdbcTemplate.query(
            "select note from marketplace.listing_moderations where listing_id=? and reason_code is distinct from 'USER_REPORT' order by id desc limit 1",
            rs -> rs.next() ? rs.getString(1) : null, listing.getId());
        return toResponse(listing, new ListingMetadata(images, details, note));
    }

    private List<ListingResponse> readListings(String selection, Object parameter) {
        return jdbcTemplate.query("""
            select l.*, u.username as seller_username, u.first_name as seller_first_name,
                   u.last_name as seller_last_name, u.phone_number as seller_phone, u.avatar_url as seller_avatar,
                   d.manufacture_year, d.registration_year, d.mileage_km,
                   d.exterior_color, d.fuel_type::text, d.transmission::text, d.engine_capacity_cc,
                   d.range_km, d.seats, d.owners_count, d.origin,
                   array(select i.public_url from marketplace.vehicle_images i
                         where i.listing_id=l.id and i.moderation_status='APPROVED'
                         order by i.primary_image desc, i.sort_order) as image_urls,
                   (select m.note from marketplace.listing_moderations m
                    where m.listing_id=l.id and m.reason_code is distinct from 'USER_REPORT'
                    order by m.id desc limit 1) as moderation_note
            from marketplace.vehicle_listings l
            join ebike_auth.users u on u.id=l.seller_id
            left join marketplace.vehicle_details d on d.listing_id=l.id
            """ + selection, (rs, rowNumber) -> readListing(rs), parameter);
    }

    private ListingResponse readListing(ResultSet rs) throws SQLException {
        List<String> images = Arrays.asList((String[]) rs.getArray("image_urls").getArray());
        String sellerName = sellerDisplayName(rs.getString("seller_first_name"),
            rs.getString("seller_last_name"), rs.getString("seller_username"));
        return new ListingResponse(
            rs.getLong("id"), rs.getObject("public_id", UUID.class), rs.getLong("seller_id"),
            sellerName, rs.getString("seller_phone"), rs.getString("seller_avatar"),
            rs.getLong("category_id"), rs.getObject("brand_id", Long.class), rs.getObject("model_id", Long.class),
            rs.getString("title"), rs.getString("slug"), rs.getString("description"),
            rs.getString("listing_type"), rs.getString("condition"), rs.getString("status"),
            rs.getBigDecimal("price"), rs.getBoolean("negotiable"), rs.getBoolean("exchange_allowed"),
            rs.getString("province"), rs.getString("district"), rs.getString("address_text"),
            images.isEmpty() ? null : images.get(0), images, integerValue(rs.getObject("manufacture_year")),
            integerValue(rs.getObject("registration_year")), integerValue(rs.getObject("mileage_km")),
            rs.getString("exterior_color"), rs.getString("fuel_type"), rs.getString("transmission"),
            integerValue(rs.getObject("engine_capacity_cc")), integerValue(rs.getObject("range_km")),
            integerValue(rs.getObject("seats")), integerValue(rs.getObject("owners_count")), rs.getString("origin"),
            rs.getLong("view_count"), rs.getLong("favorite_count"), rs.getObject("published_at", OffsetDateTime.class),
            rs.getObject("created_at", OffsetDateTime.class), rs.getString("moderation_note"));
    }

    private Map<String, Object> readDetails(ResultSet rs) throws SQLException {
        Map<String, Object> row = new HashMap<>();
        String[] names = {"manufacture_year", "registration_year", "mileage_km", "exterior_color", "fuel_type", "transmission", "engine_capacity_cc", "range_km", "seats", "owners_count", "origin"};
        for (String name : names) row.put(name, rs.getObject(name));
        return row;
    }

    private record ListingMetadata(List<String> images, Map<String, Object> details, String moderationNote) {}

    private ListingResponse toResponse(VehicleListing listing, ListingMetadata metadata) {
        User seller = listing.getSeller();
        String sellerName = sellerDisplayName(seller.getFirstName(), seller.getLastName(), seller.getUsername());
        List<String> images = metadata.images();
        String imageUrl = images.isEmpty() ? null : images.get(0);
        Map<String, Object> details = metadata.details();
        return new ListingResponse(listing.getId(), listing.getPublicId(), seller.getId(), sellerName, seller.getPhoneNumber(), seller.getAvatarUrl(), listing.getCategoryId(), listing.getBrandId(), listing.getModelId(), listing.getTitle(), listing.getSlug(), listing.getDescription(), listing.getListingType(), listing.getCondition(), listing.getStatus(), listing.getPrice(), listing.isNegotiable(), listing.isExchangeAllowed(), listing.getProvince(), listing.getDistrict(), listing.getAddressText(), imageUrl, images,
            integerValue(details.get("manufacture_year")), integerValue(details.get("registration_year")), integerValue(details.get("mileage_km")), (String) details.get("exterior_color"), (String) details.get("fuel_type"), (String) details.get("transmission"), integerValue(details.get("engine_capacity_cc")), integerValue(details.get("range_km")), integerValue(details.get("seats")), integerValue(details.get("owners_count")), (String) details.get("origin"),
            listing.getViewCount(), listing.getFavoriteCount(), listing.getPublishedAt(), listing.getCreatedAt(),
            metadata.moderationNote());
    }

    private String sellerDisplayName(String firstName, String lastName, String username) {
        String name = ((firstName == null ? "" : firstName) + " " + (lastName == null ? "" : lastName)).trim();
        return name.isBlank() ? username : name;
    }

    private String slugify(String value) {
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return normalized.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    }
    private String normalizeOptional(String value) { return value == null || value.isBlank() ? null : value.trim(); }
    private String normalizeEnum(String value) { return value == null || value.isBlank() ? null : value.trim().toUpperCase(Locale.ROOT); }
    private Integer integerValue(Object value) { return value instanceof Number number ? number.intValue() : null; }
}
