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
 @Test void duplicateSlugsProduceConflictWithoutAnAuditSuccess(){
  when(db.queryForObject("insert into marketplace.vehicle_brands(name,slug,active) values (?,?,?) returning id",Long.class,"Honda","honda",true))
   .thenThrow(new org.springframework.dao.DuplicateKeyException("duplicate"));
  var entry=new MarketplaceCatalogController.Entry(null,"Honda","honda",true,null,null);
  assertEquals(409,assertThrows(ResponseStatusException.class,()->controller.save(auth,"brands",entry)).getStatusCode().value());
  verifyNoInteractions(audit);
 }
 @Test void referencedModelsCannotMoveToAnotherBrand(){
  when(db.queryForList("select * from marketplace.vehicle_models where id=? for update",7L))
   .thenReturn(List.of(Map.of("brand_id",1L,"category_id",2L)));
  when(db.queryForObject("select exists(select 1 from marketplace.vehicle_listings where model_id=?)",Boolean.class,7L)).thenReturn(true);
  var entry=new MarketplaceCatalogController.Entry(7L,"Model","model",true,3L,2L);
  assertEquals(409,assertThrows(ResponseStatusException.class,()->controller.save(auth,"models",entry)).getStatusCode().value());
  verifyNoInteractions(audit);
  verify(db,never()).update(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.any(Object[].class));
 }}
