-- Provide a starter catalog without changing models that are maintained by staff.
WITH starter(brand_slug, category_slug, model_slug, model_name) AS (
    VALUES
        ('honda', 'xe-may', 'lead-125', 'Lead 125'),
        ('honda', 'xe-may', 'air-blade', 'Air Blade'),
        ('honda', 'xe-may', 'vision', 'Vision'),
        ('honda', 'xe-may', 'sh', 'SH'),
        ('honda', 'xe-may', 'sh-mode', 'SH Mode'),
        ('honda', 'xe-may', 'wave-alpha', 'Wave Alpha'),
        ('honda', 'xe-may', 'future', 'Future'),
        ('honda', 'xe-may', 'winner-x', 'Winner X'),
        ('honda', 'oto', 'city', 'City'),
        ('honda', 'oto', 'cr-v', 'CR-V'),
        ('yamaha', 'xe-may', 'janus', 'Janus'),
        ('yamaha', 'xe-may', 'grande', 'Grande'),
        ('yamaha', 'xe-may', 'exciter', 'Exciter'),
        ('yamaha', 'xe-may', 'sirius', 'Sirius'),
        ('yamaha', 'xe-may', 'xmax-300', 'XMAX 300'),
        ('suzuki', 'xe-may', 'v-strom-250sx', 'V-Strom 250SX'),
        ('suzuki', 'xe-thuong-mai', 'carry', 'Carry'),
        ('vinfast', 'xe-may-dien', 'evo200', 'Evo200'),
        ('vinfast', 'xe-may-dien', 'klara', 'Klara'),
        ('vinfast', 'xe-may-dien', 'feliz', 'Feliz'),
        ('vinfast', 'oto-dien', 'vf-6', 'VF 6'),
        ('vinfast', 'oto-dien', 'vf-8', 'VF 8'),
        ('dat-bike', 'xe-may-dien', 'weaver-200', 'Weaver 200'),
        ('dat-bike', 'xe-may-dien', 'weaver-plus-plus', 'Weaver++'),
        ('tesla', 'oto-dien', 'model-3', 'Model 3'),
        ('toyota', 'oto', 'vios', 'Vios'),
        ('toyota', 'oto', 'camry', 'Camry'),
        ('toyota', 'oto', 'corolla-cross', 'Corolla Cross'),
        ('hyundai', 'oto', 'accent', 'Accent'),
        ('hyundai', 'oto', 'santa-fe', 'Santa Fe'),
        ('hyundai', 'xe-thuong-mai', 'h150', 'H150'),
        ('kia', 'oto', 'carnival', 'Carnival'),
        ('kia', 'oto', 'seltos', 'Seltos'),
        ('ford', 'oto', 'ranger', 'Ranger'),
        ('ford', 'phuong-tien-khac', 'transit', 'Transit'),
        ('mercedes-benz', 'oto', 'c-class', 'C-Class'),
        ('isuzu', 'xe-thuong-mai', 'qkr', 'QKR'),
        ('giant', 'xe-dap-dien', 'explore-e-plus', 'Explore E+')
)
INSERT INTO marketplace.vehicle_models (brand_id, category_id, name, slug)
SELECT brand.id, category.id, starter.model_name, starter.model_slug
FROM starter
JOIN marketplace.vehicle_brands brand ON brand.slug = starter.brand_slug AND brand.active
JOIN marketplace.vehicle_categories category ON category.slug = starter.category_slug AND category.active
WHERE NOT EXISTS (
    SELECT 1 FROM marketplace.vehicle_models existing
    WHERE existing.brand_id = brand.id
      AND lower(existing.name) = lower(starter.model_name)
)
ON CONFLICT (brand_id, slug) DO NOTHING;
