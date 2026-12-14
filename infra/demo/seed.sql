BEGIN;

INSERT INTO business_account (id, name, slug, description, city, region, delivery_fee)
VALUES (
    :'demo_business',
    :'demo_name',
    :'demo_slug',
    'A test boutique for Cameroonian fashion and accessories. This is a demo. Use a fictional transaction reference and do not send money.',
    'Douala',
    'Littoral',
    1500
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_account (
    id, identity_issuer, identity_subject, email, display_name, email_verified, created_at, updated_at
) VALUES (
    gen_random_uuid(), :'demo_issuer', :'demo_subject', :'demo_owner_email',
    CASE WHEN :demo_promotions THEN NULL ELSE 'Test User' END,
    NOT :demo_promotions, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT (identity_issuer, identity_subject) DO NOTHING;

SELECT EXISTS (
    SELECT 1 FROM business_membership m JOIN user_account u ON u.id = m.user_id
    WHERE m.business_id = :'demo_business' AND m.role = 'OWNER'
      AND (u.identity_issuer, u.identity_subject) <> (:'demo_issuer', :'demo_subject')
) AND :demo_promotions AS demo_owner_conflict
\gset
\if :demo_owner_conflict
DO $$ BEGIN RAISE EXCEPTION 'This QA store already belongs to a different account'; END $$;
\endif

INSERT INTO business_membership (id, business_id, user_id, role)
SELECT gen_random_uuid(), :'demo_business', id, 'OWNER'
FROM user_account
WHERE identity_issuer = :'demo_issuer' AND identity_subject = :'demo_subject'
ON CONFLICT (business_id, user_id) DO NOTHING;

INSERT INTO product (
    id, business_id, product_code, name, description, category, price, stock_quantity,
    image_url, image_filename
)
SELECT
    p.id::uuid, :'demo_business', p.code, p.name, p.description,
    p.category, p.price, p.stock,
    :'demo_public_base' || '/businesses/' || :'demo_business' || '/products/' || p.asset || '.webp',
    p.code || '.webp'
FROM (VALUES
    ((:'demo_prefix' || '21'), 'ANKARA-DRESS', 'Ankara Midi Dress',
     'Pumpkin and indigo wax-print cotton with puff sleeves. Only one unit for the last-item checkout test.',
     'Clothing', 25000, 1, (:'demo_prefix' || '11')),
    ((:'demo_prefix' || '22'), 'BATIK-SHIRT', 'Forest Batik Shirt',
     'Forest-green short-sleeve cotton shirt with an ochre batik placket.',
     'Clothing', 18000, 8, (:'demo_prefix' || '12')),
    ((:'demo_prefix' || '23'), 'WOVEN-TOTE', 'Douala Woven Tote',
     'Natural raffia tote with subtle forest-green stripes and short handles.',
     'Accessories', 15000, 4, (:'demo_prefix' || '13')),
    ((:'demo_prefix' || '24'), 'WAX-POUCH', 'Pumpkin Wax-print Pouch',
     'Cotton zip pouch in pumpkin and cream geometric wax print.',
     'Accessories', 6500, 12, (:'demo_prefix' || '14')),
    ((:'demo_prefix' || '25'), 'POUCH-OUT-OF-STOCK', 'Wax-print Pouch (stock test)',
     'This zero-stock item should appear in the vendor catalogue only.',
     'Accessories', 6500, 0, (:'demo_prefix' || '14'))
) AS p(id, code, name, description, category, price, stock, asset)
ON CONFLICT (id) DO UPDATE SET image_url = EXCLUDED.image_url
WHERE split_part(product.image_url, '/businesses/', 2)
    = split_part(EXCLUDED.image_url, '/businesses/', 2)
    AND product.image_url <> EXCLUDED.image_url;

INSERT INTO vendor_payment_method (id, business_id, method_type, recipient_name, payment_number)
VALUES
    ((:'demo_prefix' || '31')::uuid, :'demo_business',
     'MTN_MOMO', 'Demo only (do not transfer)', '000000000'),
    ((:'demo_prefix' || '32')::uuid, :'demo_business',
     'ORANGE_MONEY', 'Demo only (do not transfer)', '000000001')
ON CONFLICT (business_id, method_type) DO NOTHING;

\if :demo_promotions
INSERT INTO product_promotion (product_id, enabled, kind, value, conditions, updated_by)
SELECT p.id, true, v.kind, v.value, 'Synthetic promotion for manual testing.', u.id
FROM (VALUES ('WOVEN-TOTE', 'PERCENT', 10), ('WAX-POUCH', 'FIXED', 500)) v(code, kind, value)
JOIN product p ON p.business_id = :'demo_business' AND p.product_code = v.code
JOIN user_account u ON u.identity_issuer = :'demo_issuer' AND u.identity_subject = :'demo_subject'
ON CONFLICT (product_id) DO NOTHING;
\endif

COMMIT;
