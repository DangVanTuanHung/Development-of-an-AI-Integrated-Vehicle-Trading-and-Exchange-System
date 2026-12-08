package com.ebike.marketplaceModule.service;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.SellerReviewRequest;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class SellerProfileServiceTest {
    @Test
    void rejectsReviewWithoutCompletedTransaction() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        UserRepository users = mock(UserRepository.class);
        User reviewer = new User(); reviewer.setId(11L);
        Authentication auth = mock(Authentication.class);
        when(auth.getName()).thenReturn("buyer");
        when(users.findByUsername("buyer")).thenReturn(Optional.of(reviewer));
        SellerProfileService service = new SellerProfileService(jdbc, users, mock(MarketplaceListingService.class));
        var request = new SellerReviewRequest(UUID.randomUUID(), "SALE", 5, null, "Giao dịch thuận lợi");

        var failure = assertThrows(ResponseStatusException.class, () -> service.review(22L, auth, request));
        assertEquals(HttpStatus.FORBIDDEN, failure.getStatusCode());
        verify(jdbc, never()).update(anyString(), any(Object[].class));
    }

    @Test
    void savesReviewForCompletedSaleWithVerifiedBuyer() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        UserRepository users = mock(UserRepository.class);
        User reviewer = new User(); reviewer.setId(11L);
        Authentication auth = mock(Authentication.class);
        when(auth.getName()).thenReturn("buyer");
        when(users.findByUsername("buyer")).thenReturn(Optional.of(reviewer));
        UUID transactionId = UUID.randomUUID();
        when(jdbc.queryForList(contains("from marketplace.transactions"), eq(transactionId), eq(22L), eq(11L)))
            .thenReturn(List.of(Map.of("id", 42L)));
        SellerProfileService service = new SellerProfileService(jdbc, users, mock(MarketplaceListingService.class));

        service.review(22L, auth, new SellerReviewRequest(transactionId, "SALE", 4,
            "Xe đúng mô tả", "Xe đúng như tin đăng"));

        verify(jdbc).update(startsWith("insert into marketplace.seller_reviews"),
            eq(22L), eq(11L), eq(42L), isNull(), eq(4), eq("Xe đúng mô tả"), eq("Xe đúng như tin đăng"));
    }
}
