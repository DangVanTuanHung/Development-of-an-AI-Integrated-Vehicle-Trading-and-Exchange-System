package com.ebike.config;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

class ProductionAccountInitializerTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);

    @Test
    void preservesExistingProductionAdminAndOnlyDisablesUnchangedDemoCredentials() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class))).thenReturn(1);
        when(encoder.encode(anyString())).thenReturn("random-hash");
        new ProductionAccountInitializer(jdbc, encoder, "", "", "").run(null);
        verify(jdbc).update(contains("where (username='admin.user' and password_hash=?)"),
            eq("random-hash"), eq("$2a$10$jLEp29fpNpvnAQDGZppNJeZpILS2AQXQiJunqbwJhjI3cBpDaF5Ba"),
            eq("$2a$10$tRiY3ac6Bnx5EHBkjP5ek.ofn3urim7dE36HV4uY3MpPWPficRNoy"));
        verify(jdbc, never()).update(contains("insert into"), any(Object[].class));
    }

    @Test
    void refusesProductionStartupWithoutAnAdminOrStrongBootstrapCredentials() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class))).thenReturn(0);
        assertThrows(IllegalStateException.class,
            () -> new ProductionAccountInitializer(jdbc, encoder, "", "", "").run(null));
        assertThrows(IllegalStateException.class,
            () -> new ProductionAccountInitializer(jdbc, encoder, "owner", "owner@example.com", "short").run(null));
    }

    @Test
    void createsFirstAdminUsingOnlyEncodedPassword() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class))).thenReturn(0);
        when(encoder.encode(anyString())).thenReturn("encoded-password");
        when(jdbc.queryForObject(contains("insert into ebike_auth.users"), eq(Long.class),
            eq("owner"), eq("owner@example.com"), eq("encoded-password"))).thenReturn(42L);
        new ProductionAccountInitializer(jdbc, encoder, "owner", "OWNER@example.com", "a-long-test-password-for-bootstrap").run(null);
        verify(jdbc).update(contains("insert into ebike_auth.user_roles"), eq(42L));
    }
}
