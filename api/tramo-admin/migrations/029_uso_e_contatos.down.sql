-- Desfaz a 029. Apaga o retrato de uso, as anotacoes de contato e os textos de contato.
DELETE FROM email_templates WHERE kind LIKE 'contact_%';
DROP VIEW office_overview;
DROP FUNCTION usage_day_weight(date);
DROP FUNCTION usage_holiday_name(date);
DROP FUNCTION usage_easter(integer);
DROP TABLE usage_holidays;
ALTER TABLE subscriptions DROP COLUMN customer_reason, DROP COLUMN customer_reason_note;
DROP TABLE office_news_optouts;
DROP TABLE office_contact_blocks;
DROP TABLE office_contacts;
DROP TABLE signup_view_days;
DROP TABLE office_usage_screens;
DROP TABLE office_usage_days;
DROP TABLE office_usage;
DROP TABLE usage_settings;
