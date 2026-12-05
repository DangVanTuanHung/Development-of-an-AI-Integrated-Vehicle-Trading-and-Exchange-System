-- Split the legacy broad groups into explicit marketplace categories.
-- Keep existing identifiers and unrelated listing statuses/history intact.
INSERT INTO marketplace.vehicle_categories (name, slug, active)
VALUES ('Ô tô điện','oto-dien',true), ('Xe máy điện','xe-may-dien',true),
       ('Xe đạp điện','xe-dap-dien',true), ('Xe đạp','xe-dap',true),
       ('Phụ tùng xe','phu-tung-xe',true)
ON CONFLICT (slug) DO NOTHING;
UPDATE marketplace.vehicle_categories SET name='Xe tải, xe ben' WHERE slug='xe-thuong-mai';

-- Move only identifiable historical records; ambiguous private QA records stay archived.
UPDATE marketplace.vehicle_listings l
SET category_id=(SELECT id FROM marketplace.vehicle_categories WHERE slug='oto-dien')
FROM marketplace.vehicle_categories c
WHERE c.id=l.category_id AND c.slug IN ('oto','xe-dien') AND (
  EXISTS (SELECT 1 FROM marketplace.vehicle_details d WHERE d.listing_id=l.id AND d.fuel_type::text='ELECTRIC' AND (c.slug='oto' OR d.seats>=4))
  OR l.title ~* '(VinFast VF|Tesla Model|ô tô điện|oto dien)');
UPDATE marketplace.vehicle_listings l
SET category_id=(SELECT id FROM marketplace.vehicle_categories WHERE slug='xe-may-dien')
FROM marketplace.vehicle_categories c
WHERE c.id=l.category_id AND (
  (c.slug='xe-may' AND EXISTS (SELECT 1 FROM marketplace.vehicle_details d WHERE d.listing_id=l.id AND d.fuel_type::text='ELECTRIC'))
  OR (c.slug='xe-dien' AND l.title ~* '(Dat Bike|Klara|Feliz|Evo200|xe máy điện|xe may dien)'));
UPDATE marketplace.vehicle_listings l
SET category_id=(SELECT id FROM marketplace.vehicle_categories WHERE slug='xe-dap-dien')
FROM marketplace.vehicle_categories c
WHERE c.id=l.category_id AND c.slug IN ('phuong-tien-khac','xe-dien')
AND (l.title ~* '(xe đạp điện|xe dap dien|Giant Explore E[+])'
 OR (l.title ~* '(xe đạp|xe dap)' AND EXISTS (SELECT 1 FROM marketplace.vehicle_details d WHERE d.listing_id=l.id AND d.fuel_type::text='ELECTRIC')));
UPDATE marketplace.vehicle_listings l
SET category_id=(SELECT id FROM marketplace.vehicle_categories WHERE slug='xe-dap')
FROM marketplace.vehicle_categories c
WHERE c.id=l.category_id AND c.slug='phuong-tien-khac' AND l.title ~* '^(xe đạp|xe dap)';
UPDATE marketplace.vehicle_listings l
SET category_id=(SELECT id FROM marketplace.vehicle_categories WHERE slug='phu-tung-xe')
FROM marketplace.vehicle_categories c
WHERE c.id=l.category_id AND c.slug='phuong-tien-khac' AND l.title ~* '^(phụ tùng|phu tung|phụ kiện|phu kien)';
-- Transit Premium is a passenger van, not a truck/dump truck.
UPDATE marketplace.vehicle_listings l
SET category_id=(SELECT id FROM marketplace.vehicle_categories WHERE slug='phuong-tien-khac')
FROM marketplace.vehicle_categories c
WHERE c.id=l.category_id AND c.slug='xe-thuong-mai' AND l.title ~* '^Ford Transit Premium';
UPDATE marketplace.vehicle_categories c SET active=false
WHERE c.slug='xe-dien' AND NOT EXISTS (
 SELECT 1 FROM marketplace.vehicle_listings l WHERE l.category_id=c.id AND l.status='PUBLISHED');
