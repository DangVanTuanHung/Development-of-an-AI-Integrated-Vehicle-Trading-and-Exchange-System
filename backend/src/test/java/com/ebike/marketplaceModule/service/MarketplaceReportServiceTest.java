package com.ebike.marketplaceModule.service;

import com.ebike.adminModule.repository.AdminAuditLogRepository;
import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.ListingReportRequest;
import com.ebike.marketplaceModule.entity.VehicleListing;
import com.ebike.marketplaceModule.repository.VehicleListingRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class MarketplaceReportServiceTest {
    @Test
    void rejectsUnsafeEvidenceLinkBeforeWritingReport() {
        VehicleListingRepository listings = mock(VehicleListingRepository.class);
        UserRepository users = mock(UserRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        VehicleListing listing = mock(VehicleListing.class);
        User seller = new User(); seller.setId(10L);
        User reporter = new User(); reporter.setId(11L);
        UUID listingId = UUID.randomUUID();
        when(listings.findByPublicId(listingId)).thenReturn(Optional.of(listing));
        when(users.findByUsername("reporter")).thenReturn(Optional.of(reporter));
        when(listing.getStatus()).thenReturn("PUBLISHED");
        when(listing.getSeller()).thenReturn(seller);
        MarketplaceListingService service = new MarketplaceListingService(listings, users, jdbc, mock(MarketplaceMediaStorage.class), 1024);

        ResponseStatusException failure = assertThrows(ResponseStatusException.class, () ->
            service.report("reporter", listingId, new ListingReportRequest("OTHER", "Nội dung cần kiểm tra", "javascript:alert(1)")));
        assertEquals(HttpStatus.BAD_REQUEST, failure.getStatusCode());
        verifyNoInteractions(jdbc);
    }

    @Test
    void staffCannotResolveTheirOwnReport() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(startsWith("select id from ebike_auth.users"), eq("manager")))
            .thenReturn(List.of(Map.of("id", 7L)));
        when(jdbc.queryForList(startsWith("select * from marketplace.listing_reports"), eq(42L)))
            .thenReturn(List.of(Map.of("id", 42L, "status", "OPEN", "reporter_id", 7L)));
        MarketplaceOperationsService service = new MarketplaceOperationsService(jdbc, mock(AdminAuditLogRepository.class));

        ResponseStatusException failure = assertThrows(ResponseStatusException.class, () ->
            service.resolve("manager", 42L, Map.of("action", "DISMISS", "note", "Đã kiểm tra nội dung tin")));
        assertEquals(HttpStatus.FORBIDDEN, failure.getStatusCode());
        verify(jdbc, never()).update(anyString(), any(Object[].class));
    }

    @Test
    void acknowledgementRecordsDecisionAndNotifiesReporter() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminAuditLogRepository audit = mock(AdminAuditLogRepository.class);
        UUID listingId = UUID.randomUUID();
        when(jdbc.queryForList(startsWith("select id from ebike_auth.users"), eq("manager")))
            .thenReturn(List.of(Map.of("id", 7L)));
        when(jdbc.queryForList(startsWith("select * from marketplace.listing_reports"), eq(42L)))
            .thenReturn(List.of(Map.of("id", 42L, "status", "OPEN", "reporter_id", 11L, "listing_id", 15L)));
        when(jdbc.queryForList(startsWith("select public_id,seller_id,title,status"), eq(15L)))
            .thenReturn(List.of(Map.of("public_id", listingId, "seller_id", 10L, "title", "Xe mẫu", "status", "SOLD")));
        MarketplaceOperationsService service = new MarketplaceOperationsService(jdbc, audit);

        Map<String, Object> result = service.resolve("manager", 42L,
            Map.of("action", "ACKNOWLEDGE", "note", "Đã kiểm tra và ghi nhận thông tin"));

        assertEquals("RESOLVED", result.get("status"));
        verify(jdbc).update(startsWith("update marketplace.listing_reports set status="),
            eq("RESOLVED"), eq("ACKNOWLEDGE"), eq("Đã kiểm tra và ghi nhận thông tin"), eq(7L), eq(42L));
        verify(jdbc).update(contains("insert into ebike_user.notifications"),
            eq(11L), eq("Kết quả báo cáo tin đăng"), anyString(), eq("/my-reports"));
        verify(audit).save(any());
    }
}
