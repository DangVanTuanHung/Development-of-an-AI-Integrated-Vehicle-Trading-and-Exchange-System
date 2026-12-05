package com.ebike.marketplaceModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.entity.VehicleListing;
import com.ebike.marketplaceModule.repository.VehicleListingRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;

class MarketplaceListingAvatarTest {
    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"/api/v1/media/marketplace/avatar-seller.png", "https://example.com/avatar.jpg"})
    void detailReturnsTheListingSellersCurrentAvatar(String avatarUrl) throws Exception {
        var listings = mock(VehicleListingRepository.class);
        var users = mock(UserRepository.class);
        var jdbc = mock(JdbcTemplate.class);
        var listing = mock(VehicleListing.class);
        var seller = new User();
        seller.setUsername("seller");
        seller.setAvatarUrl(avatarUrl);
        var publicId = UUID.randomUUID();
        when(listing.getId()).thenReturn(42L);
        when(listing.getPublicId()).thenReturn(publicId);
        when(listing.getSeller()).thenReturn(seller);
        when(listings.findByPublicId(publicId)).thenReturn(Optional.of(listing));
        when(jdbc.query(startsWith("select manufacture_year"),
            org.mockito.ArgumentMatchers.<ResultSetExtractor<Map<String, Object>>>any(), eq(42L)))
            .thenReturn(Map.of());
        var service = new MarketplaceListingService(listings, users, jdbc, mock(MarketplaceMediaStorage.class), 1024L);

        var response = service.detail(publicId);
        assertEquals(avatarUrl, response.sellerAvatarUrl());
        var json = new ObjectMapper().findAndRegisterModules().valueToTree(response);
        assertTrue(json.has("sellerAvatarUrl"));
        if (avatarUrl == null) assertTrue(json.get("sellerAvatarUrl").isNull());
        else assertEquals(avatarUrl, json.get("sellerAvatarUrl").asText());

        seller.setAvatarUrl("/api/v1/media/marketplace/avatar-updated.png");
        assertEquals(seller.getAvatarUrl(), service.detail(publicId).sellerAvatarUrl());
        verifyNoInteractions(users);
    }
}
