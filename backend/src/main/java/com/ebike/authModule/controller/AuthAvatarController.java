package com.ebike.authModule.controller;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.service.MarketplaceMediaStorage;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/auth/profile")
public class AuthAvatarController {
    private final UserRepository users;
    private final MarketplaceMediaStorage storage;

    public AuthAvatarController(UserRepository users, MarketplaceMediaStorage storage) {
        this.users = users;
        this.storage = storage;
    }

    @PostMapping(value = "/avatar", consumes = "multipart/form-data")
    @Transactional
    public Map<String, String> upload(Authentication auth, @RequestPart("file") MultipartFile file) {
        if (file == null || file.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vui lòng chọn ảnh");
        if (file.getSize() > 5L * 1024 * 1024) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Ảnh đại diện không được quá 5 MB");
        String mime = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        String extension = switch (mime) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Chỉ hỗ trợ JPEG, PNG và WebP");
        };
        try {
            String name = "avatar-" + UUID.randomUUID() + extension;
            String url = storage.save(name, file.getBytes(), mime);
            User user = users.findByUsername(auth.getName()).orElseThrow();
            user.setAvatarUrl(url);
            users.save(user);
            return Map.of("avatarUrl", url);
        } catch (ResponseStatusException ex) { throw ex; }
        catch (Exception ex) { throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Không thể lưu ảnh đại diện", ex); }
    }
}
