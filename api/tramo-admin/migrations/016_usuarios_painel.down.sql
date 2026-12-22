-- desfaz a 016.

ALTER TABLE admin_users DROP COLUMN password_changed_at;
ALTER TABLE admin_users DROP COLUMN deactivated_at;
ALTER TABLE admin_users DROP COLUMN created_by;
ALTER TABLE admin_users DROP COLUMN must_change_password;
