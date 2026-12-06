package com.ebike.authModule.service;

import com.ebike.authModule.entity.Permission;
import com.ebike.authModule.entity.Role;
import com.ebike.authModule.entity.User;
import com.ebike.authModule.entity.UserPermission;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class PermissionService {
    private final JdbcTemplate jdbc;

    public PermissionService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record RequestIdentity(String username, boolean active, List<String> roles, List<String> permissions) {}

    public Optional<RequestIdentity> findRequestIdentity(String usernameOrEmail) {
        if (usernameOrEmail == null || usernameOrEmail.isBlank()) return Optional.empty();
        String name = usernameOrEmail.trim();
        return jdbc.query("""
            with viewer as (
                select id, username, is_active from ebike_auth.users
                where username=? or email=? order by case when username=? then 0 else 1 end limit 1
            )
            select v.username, v.is_active,
                array(select r.name from ebike_auth.user_roles ur join ebike_auth.roles r on r.id=ur.role_id
                      where ur.user_id=v.id) as role_names,
                array(
                    (select p.code from ebike_auth.user_roles ur
                     join ebike_auth.role_permissions rp on rp.role_id=ur.role_id
                     join ebike_auth.permissions p on p.id=rp.permission_id where ur.user_id=v.id
                     union
                     select p.code from ebike_auth.user_permissions up join ebike_auth.permissions p on p.id=up.permission_id
                     where up.user_id=v.id and up.granted is true)
                    except
                    select p.code from ebike_auth.user_permissions up join ebike_auth.permissions p on p.id=up.permission_id
                    where up.user_id=v.id and up.granted is distinct from true
                ) as permission_codes
            from viewer v
            """, rs -> {
                if (!rs.next()) return Optional.empty();
                return Optional.of(new RequestIdentity(rs.getString("username"), rs.getBoolean("is_active"),
                    Arrays.asList((String[]) rs.getArray("role_names").getArray()),
                    Arrays.asList((String[]) rs.getArray("permission_codes").getArray())));
            }, name, name.toLowerCase(Locale.ROOT), name);
    }

    public Set<String> resolvePermissionCodes(User user) {
        Set<String> rolePermissions = user.getRoles()
            .stream()
            .map(Role::getPermissions)
            .flatMap(Set::stream)
            .map(Permission::getCode)
            .collect(Collectors.toSet());

        Set<String> directPermissions = user.getUserPermissions()
            .stream()
            .filter(UserPermission::getGranted)
            .map(UserPermission::getPermission)
            .map(Permission::getCode)
            .collect(Collectors.toSet());

        Set<String> deniedPermissions = user.getUserPermissions()
            .stream()
            .filter(userPermission -> !Boolean.TRUE.equals(userPermission.getGranted()))
            .map(UserPermission::getPermission)
            .map(Permission::getCode)
            .collect(Collectors.toSet());

        rolePermissions.addAll(directPermissions);
        rolePermissions.removeAll(deniedPermissions);
        return rolePermissions;
    }

    public boolean hasPermission(User user, String permissionCode) {
        return resolvePermissionCodes(user).contains(permissionCode);
    }
}
