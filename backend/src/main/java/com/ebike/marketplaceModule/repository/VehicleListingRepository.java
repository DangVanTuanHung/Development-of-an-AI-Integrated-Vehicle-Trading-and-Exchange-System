package com.ebike.marketplaceModule.repository;

import com.ebike.marketplaceModule.entity.VehicleListing;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VehicleListingRepository extends JpaRepository<VehicleListing, Long> {
    @EntityGraph(attributePaths = "seller")
    List<VehicleListing> findByStatusOrderByPublishedAtDesc(String status);

    @EntityGraph(attributePaths = "seller")
    List<VehicleListing> findBySellerUsernameOrderByCreatedAtDesc(String username);

    @EntityGraph(attributePaths = "seller")
    List<VehicleListing> findByIdIn(List<Long> ids);
    Optional<VehicleListing> findByPublicId(java.util.UUID publicId);
}

