package com.ebike.config;

import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Disable the documented demo credentials before a production instance becomes ready. */
@Component
@Profile("prod")
public class ProductionAccountInitializer implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final String username;
    private final String email;
    private final String password;

    public ProductionAccountInitializer(JdbcTemplate jdbc, PasswordEncoder encoder,
            @Value("${APP_BOOTSTRAP_ADMIN_USERNAME:}") String username,
            @Value("${APP_BOOTSTRAP_ADMIN_EMAIL:}") String email,
            @Value("${APP_BOOTSTRAP_ADMIN_PASSWORD:}") String password) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.username = username;
        this.email = email;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        jdbc.update("""
            update ebike_auth.users set is_active=false, password_hash=?
            where (username='admin.user' and password_hash=?)
               or (username='manager.user' and password_hash=?)
            """, encoder.encode(UUID.randomUUID().toString()),
            "$2a$10$jLEp29fpNpvnAQDGZppNJeZpILS2AQXQiJunqbwJhjI3cBpDaF5Ba",
            "$2a$10$tRiY3ac6Bnx5EHBkjP5ek.ofn3urim7dE36HV4uY3MpPWPficRNoy");

        Integer admins = jdbc.queryForObject("""
            select count(*) from ebike_auth.users u
            join ebike_auth.user_roles ur on ur.user_id=u.id
            join ebike_auth.roles r on r.id=ur.role_id
            where u.is_active=true and r.name='ADMIN'
            """, Integer.class);
        if (admins != null && admins > 0) return;
        if (username.isBlank() || !email.contains("@") || password.length() < 16 || password.contains("CHANGE_ME")) {
            throw new IllegalStateException("Set APP_BOOTSTRAP_ADMIN_USERNAME, APP_BOOTSTRAP_ADMIN_EMAIL and a random APP_BOOTSTRAP_ADMIN_PASSWORD (at least 16 characters) for the first production start.");
        }
        Long id = jdbc.queryForObject("""
            insert into ebike_auth.users(username,email,password_hash,first_name,last_name,is_active,is_verified,email_verified_at)
            values (?,?,?,'MOTIONX','Admin',true,true,CURRENT_TIMESTAMP) returning id
            """, Long.class, username.trim(), email.trim().toLowerCase(java.util.Locale.ROOT), encoder.encode(password));
        jdbc.update("insert into ebike_auth.user_roles(user_id,role_id) select ?,id from ebike_auth.roles where name='ADMIN'", id);
    }
}
