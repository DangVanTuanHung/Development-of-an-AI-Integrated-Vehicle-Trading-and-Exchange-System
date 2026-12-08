package com.ebike.marketplaceModule.controller;

import com.ebike.marketplaceModule.dto.SellerProfileResponse;
import com.ebike.marketplaceModule.dto.SellerReviewRequest;
import com.ebike.marketplaceModule.service.SellerProfileService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/marketplace/sellers")
public class SellerProfileController {
    private final SellerProfileService service;
    public SellerProfileController(SellerProfileService service) { this.service = service; }

    @GetMapping("/{sellerId}")
    public ResponseEntity<SellerProfileResponse> profile(@PathVariable long sellerId, Authentication auth) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.profile(sellerId, auth));
    }

    @PostMapping("/{sellerId}/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Boolean> review(@PathVariable long sellerId, Authentication auth,
                                       @Valid @RequestBody SellerReviewRequest request) {
        service.review(sellerId, auth, request);
        return Map.of("created", true);
    }

    @PostMapping("/{sellerId}/follow")
    public Map<String, Object> toggleFollow(@PathVariable long sellerId, Authentication auth) {
        return service.toggleFollow(sellerId, auth);
    }
}
