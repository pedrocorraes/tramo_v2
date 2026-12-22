-- desfaz a 014.

ALTER TABLE invoices DROP CONSTRAINT invoices_discount_check;
ALTER TABLE invoices DROP COLUMN coupon_id;
ALTER TABLE invoices DROP COLUMN discount_cents;
ALTER TABLE subscriptions DROP CONSTRAINT subscriptions_coupon_charges_check;
ALTER TABLE subscriptions DROP COLUMN coupon_charges_used;
ALTER TABLE subscriptions DROP COLUMN coupon_id;
DROP TABLE coupon_redemptions;
DROP TABLE coupon_plans;
DROP TABLE coupons;
