package com.ebike.marketplaceModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

class MarketplaceDiscoveryServiceTest {
 private final JdbcTemplate db=mock(JdbcTemplate.class);
 private final MarketplaceTransactionService users=mock(MarketplaceTransactionService.class);
 private final MarketplaceDiscoveryService service=new MarketplaceDiscoveryService(db,users,mock(MarketplaceListingService.class),new ObjectMapper());
 @Test void rejectsMalformedNumericRangesBeforeQueryingListings(){
  for(var filters:List.of(Map.of("minPrice","20","maxPrice","10"),Map.of("minYear","2020.5"),Map.of("brandId","0"),Map.of("maxMileage","-1"))){
   assertEquals(400,assertThrows(ResponseStatusException.class,()->service.search(filters,0,12)).getStatusCode().value());
  }
  verifyNoInteractions(db);
 }
 @Test void searchSeparatesWhitespaceAndEscapesLiteralWildcards(){
  when(db.queryForObject(anyString(),eq(Long.class),any(Object[].class))).thenReturn(0L);
  service.search(Map.of("q","bike\t50%_"),0,12);
  verify(db).queryForObject(contains("l.province,l.district"),eq(Long.class),eq("%bike%"),eq("%50\\%\\_%"));
 }
 @Test void invalidPageBoundsNeverHitTheDatabase(){
  for(int page:List.of(-1,10001)) assertThrows(ResponseStatusException.class,()->service.search(Map.of(),page,12));
  for(int size:List.of(0,25)) assertThrows(ResponseStatusException.class,()->service.search(Map.of(),0,size));
  verifyNoInteractions(db);
 }
 @Test void comparisonRejectsNullAndOversizedInputs(){
  assertThrows(ResponseStatusException.class,()->service.compare(null));
  assertThrows(ResponseStatusException.class,()->service.compare(Arrays.asList((UUID)null)));
  assertThrows(ResponseStatusException.class,()->service.compare(Collections.nCopies(4,UUID.randomUUID())));
  verifyNoInteractions(db,users);
 }
 @Test void clearHistoryIsScopedToTheAuthenticatedActor(){
  when(users.actor("buyer")).thenReturn(7L);
  service.clearRecent("buyer");
  verify(db).update("delete from marketplace.recent_views where user_id=?",7L);
 }
}
