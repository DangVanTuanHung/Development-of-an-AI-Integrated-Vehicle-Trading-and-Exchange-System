package com.ebike.marketplaceModule.service;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.SellerProfileResponse;
import com.ebike.marketplaceModule.dto.SellerProfileResponse.ListingCard;
import com.ebike.marketplaceModule.dto.SellerProfileResponse.ReviewCard;
import com.ebike.marketplaceModule.dto.SellerProfileResponse.ReviewableTransaction;
import com.ebike.marketplaceModule.dto.SellerReviewRequest;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SellerProfileService {
    private static final Set<String> REVIEW_TAGS = Set.of(
        "Xe đúng mô tả", "Giao tiếp lịch sự", "Thủ tục thuận tiện", "Giao xe đúng hẹn"
    );
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final MarketplaceListingService listings;

    public SellerProfileService(JdbcTemplate jdbc, UserRepository users, MarketplaceListingService listings) {
        this.jdbc = jdbc;
        this.users = users;
        this.listings = listings;
    }

    @Transactional(readOnly = true)
    public SellerProfileResponse profile(long sellerId, Authentication auth) {
        User seller = users.findById(sellerId).filter(user -> Boolean.TRUE.equals(user.getActive()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người đăng tin"));
        User viewer = auth == null ? null : users.findByUsername(auth.getName()).orElse(null);
        Integer publicCount = jdbc.queryForObject("""
            select count(*) from marketplace.vehicle_listings
            where seller_id = ? and status in ('PUBLISHED','RESERVED','SOLD','EXCHANGED')
            """, Integer.class, sellerId);
        if ((publicCount == null || publicCount == 0) && (viewer == null || !viewer.getId().equals(sellerId))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng chưa có tin đăng công khai");
        }
        List<ListingCard> cards = jdbc.query("""
            select l.public_id, l.title, l.price, l.status, l.province, l.district, l.published_at,
                   (select i.public_url from marketplace.vehicle_images i
                    where i.listing_id = l.id and i.moderation_status = 'APPROVED'
                    order by i.primary_image desc, i.sort_order limit 1) as image_url
            from marketplace.vehicle_listings l
            where l.seller_id = ? and l.status in ('PUBLISHED','RESERVED','SOLD','EXCHANGED')
            order by coalesce(l.published_at, l.created_at) desc
            """, (rs, row) -> new ListingCard(
                rs.getObject("public_id", UUID.class), rs.getString("title"), rs.getBigDecimal("price"),
                rs.getString("status"), rs.getString("image_url"), rs.getString("province"),
                rs.getString("district"), instant(rs.getTimestamp("published_at"))
            ), sellerId);
        List<ReviewCard> reviews = jdbc.query("""
            select r.public_id, r.rating, r.tag, r.comment, r.created_at,
                   u.first_name, u.last_name, u.username, u.avatar_url,
                   l.title as listing_title
            from marketplace.seller_reviews r
            join ebike_auth.users u on u.id = r.reviewer_id
            left join marketplace.transactions t on t.id = r.transaction_id
            left join marketplace.exchange_transactions e on e.id = r.exchange_transaction_id
            left join marketplace.vehicle_listings l on l.id = coalesce(t.listing_id,
                case when e.initiator_id = r.seller_id then e.offered_listing_id else e.requested_listing_id end)
            where r.seller_id = ? and r.status = 'VISIBLE' order by r.created_at desc
            """, (rs, row) -> new ReviewCard(
                rs.getObject("public_id", UUID.class), displayName(rs.getString("first_name"), rs.getString("last_name"), rs.getString("username")),
                rs.getString("avatar_url"), rs.getInt("rating"), rs.getString("tag"),
                rs.getString("comment"), rs.getString("listing_title"), instant(rs.getTimestamp("created_at"))
            ), sellerId);
        List<ReviewableTransaction> reviewable = viewer == null || viewer.getId().equals(sellerId)
            ? List.of() : reviewableTransactions(sellerId, viewer.getId());
        String location = cards.stream().filter(c -> c.province() != null).findFirst()
            .map(c -> (c.district() == null || c.district().isBlank() ? "" : c.district() + ", ") + c.province())
            .orElse(null);
        Long followerCount = jdbc.queryForObject("select count(*) from marketplace.seller_follows where seller_id = ?", Long.class, sellerId);
        boolean following = viewer != null && Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from marketplace.seller_follows where follower_id = ? and seller_id = ?)
            """, Boolean.class, viewer.getId(), sellerId));
        return new SellerProfileResponse(sellerId,
            displayName(seller.getFirstName(), seller.getLastName(), seller.getUsername()),
            seller.getAvatarUrl(), seller.getCreatedAt().toLocalDate(), location,
            listings.summaryForSeller(sellerId, Boolean.TRUE.equals(seller.getVerified())),
            following, followerCount == null ? 0 : followerCount, cards, reviews, reviewable);
    }

    @Transactional
    public Map<String, Object> toggleFollow(long sellerId, Authentication auth) {
        User follower = users.findByUsername(auth.getName())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (follower.getId().equals(sellerId))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không thể tự theo dõi");
        if (users.findById(sellerId).filter(user -> Boolean.TRUE.equals(user.getActive())).isEmpty())
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người đăng tin");
        Integer publicListings = jdbc.queryForObject("""
            select count(*) from marketplace.vehicle_listings
            where seller_id = ? and status in ('PUBLISHED','RESERVED','SOLD','EXCHANGED')
            """, Integer.class, sellerId);
        if (publicListings == null || publicListings == 0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng chưa có tin đăng công khai");
        int deleted = jdbc.update("delete from marketplace.seller_follows where follower_id = ? and seller_id = ?", follower.getId(), sellerId);
        boolean following = deleted == 0;
        if (following) jdbc.update("""
            insert into marketplace.seller_follows(follower_id, seller_id) values (?, ?)
            on conflict do nothing
            """, follower.getId(), sellerId);
        Long count = jdbc.queryForObject("select count(*) from marketplace.seller_follows where seller_id = ?", Long.class, sellerId);
        return Map.of("following", following, "followerCount", count == null ? 0L : count);
    }

    private List<ReviewableTransaction> reviewableTransactions(long sellerId, long reviewerId) {
        List<ReviewableTransaction> result = new ArrayList<>();
        result.addAll(jdbc.query("""
            select t.public_id, l.title from marketplace.transactions t
            join marketplace.vehicle_listings l on l.id = t.listing_id
            where t.seller_id = ? and t.buyer_id = ? and t.status = 'COMPLETED'
              and not exists (select 1 from marketplace.seller_reviews r where r.transaction_id = t.id and r.reviewer_id = t.buyer_id)
            order by t.completed_at desc
            """, (rs, row) -> new ReviewableTransaction(rs.getObject("public_id", UUID.class), "SALE", rs.getString("title")), sellerId, reviewerId));
        result.addAll(jdbc.query("""
            select e.public_id, case when e.initiator_id = ? then offered.title else requested.title end as title
            from marketplace.exchange_transactions e
            join marketplace.vehicle_listings offered on offered.id = e.offered_listing_id
            join marketplace.vehicle_listings requested on requested.id = e.requested_listing_id
            where e.status = 'COMPLETED'
              and ((e.initiator_id = ? and e.recipient_id = ?) or (e.recipient_id = ? and e.initiator_id = ?))
              and not exists (select 1 from marketplace.seller_reviews r
                              where r.exchange_transaction_id = e.id and r.seller_id = ?)
            order by e.completed_at desc
            """, (rs, row) -> new ReviewableTransaction(rs.getObject("public_id", UUID.class), "EXCHANGE", rs.getString("title")),
            sellerId, sellerId, reviewerId, sellerId, reviewerId, sellerId));
        return result;
    }

    @Transactional
    public void review(long sellerId, Authentication auth, SellerReviewRequest request) {
        User reviewer = users.findByUsername(auth.getName())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (reviewer.getId().equals(sellerId)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không thể tự đánh giá");
        String comment = request.comment().trim();
        if (comment.length() < 10 || comment.length() > 2000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nhận xét cần từ 10 đến 2000 ký tự");
        String tag = request.tag() == null || request.tag().isBlank() ? null : request.tag().trim();
        if (tag != null && !REVIEW_TAGS.contains(tag))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nhãn đánh giá không hợp lệ");
        boolean exchange = "EXCHANGE".equals(request.kind());
        if (!exchange && !"SALE".equals(request.kind()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Loại giao dịch không hợp lệ");
        List<Map<String, Object>> transactions = exchange ? jdbc.queryForList("""
            select id from marketplace.exchange_transactions
            where public_id = ? and status = 'COMPLETED'
              and ((initiator_id = ? and recipient_id = ?) or (recipient_id = ? and initiator_id = ?))
            """, request.transactionPublicId(), sellerId, reviewer.getId(), sellerId, reviewer.getId())
            : jdbc.queryForList("""
            select id from marketplace.transactions
            where public_id = ? and seller_id = ? and buyer_id = ? and status = 'COMPLETED'
            """, request.transactionPublicId(), sellerId, reviewer.getId());
        if (transactions.isEmpty())
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ có thể đánh giá sau khi hoàn tất giao dịch");
        long transactionId = ((Number) transactions.get(0).get("id")).longValue();
        try {
            jdbc.update("""
                insert into marketplace.seller_reviews
                    (seller_id, reviewer_id, transaction_id, exchange_transaction_id, rating, tag, comment)
                values (?, ?, ?, ?, ?, ?, ?)
                """, sellerId, reviewer.getId(), exchange ? null : transactionId,
                exchange ? transactionId : null, request.rating(), tag, comment);
        } catch (DuplicateKeyException duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Giao dịch này đã được đánh giá");
        }
    }

    private static String displayName(String first, String last, String username) {
        String name = ((first == null ? "" : first) + " " + (last == null ? "" : last)).trim();
        return name.isBlank() ? username : name;
    }

    private static java.time.Instant instant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }
}
