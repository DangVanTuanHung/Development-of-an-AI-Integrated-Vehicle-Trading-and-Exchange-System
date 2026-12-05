package com.ebike.marketplaceModule.controller;

import com.ebike.marketplaceModule.dto.ListingComparisonRequest;
import com.ebike.marketplaceModule.dto.ListingComparisonResponse;
import com.ebike.marketplaceModule.service.ListingComparisonService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/marketplace/comparisons")
public class ListingComparisonController {
    private final ListingComparisonService service;
    public ListingComparisonController(ListingComparisonService service) { this.service = service; }

    @GetMapping
    public ListingComparisonResponse compare(@RequestParam List<UUID> ids) {
        return service.compare(ids);
    }

    @PostMapping("/analyze")
    public ListingComparisonResponse.Analysis analyze(@Valid @RequestBody ListingComparisonRequest request) {
        return service.analyze(request);
    }
}
