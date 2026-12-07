BEGIN;

INSERT INTO business_account (id, name, slug, description, city, region, delivery_fee)
VALUES (
    'a2000000-0000-4000-8000-000000000001',
    'Maison Ndé Demo',
    'maison-nde-demo',
    'A test boutique for Cameroonian fashion and accessories. This is a demo. Use a fictional transaction reference and do not send money.',
    'Douala',
    'Littoral',
    1500
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_account (
    id, identity_issuer, identity_subject, email, display_name, email_verified, created_at, updated_at
) VALUES (
    gen_random_uuid(), :'demo_issuer', :'demo_subject', 'test-user@kamerbiz.local', 'Test User',
    TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT (identity_issuer, identity_subject) DO NOTHING;

INSERT INTO business_membership (id, business_id, user_id, role)
SELECT gen_random_uuid(), 'a2000000-0000-4000-8000-000000000001', id, 'OWNER'
FROM user_account
WHERE identity_issuer = :'demo_issuer' AND identity_subject = :'demo_subject'
ON CONFLICT (business_id, user_id) DO NOTHING;

INSERT INTO product (
    id, business_id, product_code, name, description, category, price, stock_quantity,
    image_url, image_filename
)
SELECT
    p.id::uuid, 'a2000000-0000-4000-8000-000000000001', p.code, p.name, p.description,
    p.category, p.price, p.stock,
    :'demo_public_base' || '/businesses/a2000000-0000-4000-8000-000000000001/products/' || p.asset || '.webp',
    p.code || '.webp'
FROM (VALUES
    ('a2000000-0000-4000-8000-000000000021', 'ANKARA-DRESS', 'Ankara Midi Dress',
     'Pumpkin and indigo wax-print cotton with puff sleeves. Only one unit for the last-item checkout test.',
     'Clothing', 25000, 1, 'a2000000-0000-4000-8000-000000000011'),
    ('a2000000-0000-4000-8000-000000000022', 'BATIK-SHIRT', 'Forest Batik Shirt',
     'Forest-green short-sleeve cotton shirt with an ochre batik placket.',
     'Clothing', 18000, 8, 'a2000000-0000-4000-8000-000000000012'),
    ('a2000000-0000-4000-8000-000000000023', 'WOVEN-TOTE', 'Douala Woven Tote',
     'Natural raffia tote with subtle forest-green stripes and short handles.',
     'Accessories', 15000, 4, 'a2000000-0000-4000-8000-000000000013'),
    ('a2000000-0000-4000-8000-000000000024', 'WAX-POUCH', 'Pumpkin Wax-print Pouch',
     'Cotton zip pouch in pumpkin and cream geometric wax print.',
     'Accessories', 6500, 12, 'a2000000-0000-4000-8000-000000000014'),
    ('a2000000-0000-4000-8000-000000000025', 'POUCH-OUT-OF-STOCK', 'Wax-print Pouch (stock test)',
     'This zero-stock item should appear in the vendor catalogue only.',
     'Accessories', 6500, 0, 'a2000000-0000-4000-8000-000000000014')
) AS p(id, code, name, description, category, price, stock, asset)
ON CONFLICT (id) DO UPDATE SET image_url = EXCLUDED.image_url
WHERE split_part(product.image_url, '/businesses/', 2)
    = split_part(EXCLUDED.image_url, '/businesses/', 2)
    AND product.image_url <> EXCLUDED.image_url;

INSERT INTO vendor_payment_method (id, business_id, method_type, recipient_name, payment_number)
VALUES
    ('a2000000-0000-4000-8000-000000000031', 'a2000000-0000-4000-8000-000000000001',
     'MTN_MOMO', 'Demo only (do not transfer)', '000000000'),
    ('a2000000-0000-4000-8000-000000000032', 'a2000000-0000-4000-8000-000000000001',
     'ORANGE_MONEY', 'Demo only (do not transfer)', '000000001')
ON CONFLICT (business_id, method_type) DO NOTHING;

COMMIT;
