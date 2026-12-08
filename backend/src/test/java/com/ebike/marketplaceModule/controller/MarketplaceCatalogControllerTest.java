package com.ebike.marketplaceModule.controller;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.ebike.adminModule.repository.AdminAuditLogRepository;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
class MarketplaceCatalogControllerTest {
 final JdbcTemplate db=mock(JdbcTemplate.class);
 final AdminAuditLogRepository audit=mock(AdminAuditLogRepository.class);
 final Authentication auth=mock(Authentication.class);
 final MarketplaceCatalogController controller=new MarketplaceCatalogController(db,audit);
 @Test void malformedCatalogEntriesAreRejectedBeforeMutation(){
  var invalid=List.of(
   new MarketplaceCatalogController.Entry(-1L,"Honda","honda",true,null,null),
   new MarketplaceCatalogController.Entry(null," ","honda",true,null,null),
   new MarketplaceCatalogController.Entry(null,"Honda","Honda",true,null,null),
   new MarketplaceCatalogController.Entry(null,"Honda","bad--slug",true,null,null),
   new MarketplaceCatalogController.Entry(null,"Honda","honda",null,null,null));
  for(var entry:invalid)assertEquals(400,assertThrows(ResponseStatusException.class,()->controller.save(auth,"brands",entry)).getStatusCode().value());
  verifyNoInteractions(db,audit);
 }
 @Test void unsupportedCatalogKindsCannotBecomeSqlIdentifiers(){
  assertEquals(404,assertThrows(ResponseStatusException.class,()->controller.list("users;drop table users")).getStatusCode().value());
  verifyNoInteractions(db);
 }
}
