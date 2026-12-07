-- Datos de la suite E2E real del Marketing System. Lo aplica stack.mjs sobre una base desechable
-- recién migrada, después del seed de referencia (el plan 3 incluye las features 108-111 de
-- marketing) y de seed:admin (company 1, merchant 1 y el portal_admin, user 1). Ids fijos:
-- marketing-real.spec.ts compara los números de pantalla con esto.
--
-- Company 2 "Harbor Bistro Group" (USD, plan 3): merchants 2 Downtown y 3 Uptown.
-- Usuario de la prueba: admin@harborbistro-e2e.com (merchant_admin de Downtown, misma contraseña
-- que el portal_admin). Todo lo de Uptown (merchant 3) no debe verse nunca en pantalla.
--
-- Campañas de Downtown (7 visibles; la 8 está borrada):
--   DRAFT 2 (5 INAPP, 6 POPUP) · SCHEDULED 2 (3 PUSH, 4 EMAIL) · SENT 2 (1 EMAIL, 2 SMS) · CANCELLED 1 (7 SMS)
--   Canales: EMAIL 2 · SMS 2 · PUSH 1 · INAPP 1 · POPUP 1
-- Automations de Downtown: 1-4 (3 pausada), 5 borrada.
-- Automation actions: 9 de Downtown (8 activas, 1 borrada), 1 de Uptown.
-- Audiencia de Downtown: 10 filas (2 PENDING, 1 SENT, 2 DELIVERED, 1 OPENED, 2 CLICKED, 2 FAILED).
BEGIN;

INSERT INTO company (id, name, legal_name, status, email, phone, tax_id, address, city, state, country, base_currency) VALUES
  (2, 'Harbor Bistro Group', 'Harbor Bistro Group LLC', 'active', 'finance@harborbistro-e2e.com', '+1 415 555 0100', '94-1234567', '1 Embarcadero Center', 'San Francisco', 'California', 'United States', 'USD');

INSERT INTO company_subscription (company_id, plan_id, "startDate", "endDate", "renewalDate", status, payment_method) VALUES
  (2, 3, CURRENT_DATE - 30, CURRENT_DATE + 335, CURRENT_DATE + 335, 'active', 'card');

INSERT INTO merchant (id, name, email, phone, tax_id, address, city, state, country, timezone, status, "companyId") VALUES
  (2, 'Harbor Bistro Downtown', 'downtown@harborbistro-e2e.com', '+1 415 555 0101', '94-1234567', '100 Market Street', 'San Francisco', 'California', 'United States', 'America/Los_Angeles', 'active', 2),
  (3, 'Harbor Bistro Uptown', 'uptown@harborbistro-e2e.com', '+1 415 555 0102', '94-1234567', '2200 Fillmore Street', 'San Francisco', 'California', 'United States', 'America/Los_Angeles', 'active', 2);

-- Misma contraseña que el portal_admin (E2eMarketingOwner123!)
INSERT INTO users (id, username, email, password, role, scope, "isActive", "merchantId")
SELECT v.id, v.username, v.email, (SELECT password FROM users WHERE id = 1), v.role::users_role_enum, v.scope::users_scope_enum, true, v.merchant
  FROM (VALUES
    (2, 'laura_admin', 'admin@harborbistro-e2e.com', 'merchant_admin', 'merchant_web', 2),
    (3, 'tom_uptown', 'admin@harborbistro-uptown-e2e.com', 'merchant_admin', 'merchant_web', 3)
  ) AS v(id, username, email, role, scope, merchant);

INSERT INTO collaborator (id, user_id, merchant_id, name, role, status) VALUES
  (1, 2, 2, 'Laura Admin', 'manager', 'active'),
  (2, 3, 3, 'Tom Uptown', 'manager', 'active');

-- Clientes 1-6 de Downtown, 7 de Uptown
INSERT INTO customer (id, name, email, phone, document_id, address, city, state, country, "merchantId", "companyId") VALUES
  (1, 'Olivia Martinez', 'olivia@guests-e2e.com', '+1 415 555 0201', NULL, '10 Mission Street', 'San Francisco', 'California', 'United States', 2, 2),
  (2, 'Noah Kim', 'noah@guests-e2e.com', '+1 415 555 0202', NULL, '22 Howard Street', 'San Francisco', 'California', 'United States', 2, 2),
  (3, 'Emma Johnson', 'emma@guests-e2e.com', '+1 415 555 0203', NULL, '35 Folsom Street', 'San Francisco', 'California', 'United States', 2, 2),
  (4, 'Liam Chen', 'liam@guests-e2e.com', '+1 415 555 0204', NULL, '48 Harrison Street', 'San Francisco', 'California', 'United States', 2, 2),
  (5, 'Ava Patel', 'ava@guests-e2e.com', '+1 415 555 0205', NULL, '51 Bryant Street', 'San Francisco', 'California', 'United States', 2, 2),
  (6, 'Lucas Rossi', 'lucas@guests-e2e.com', '+1 415 555 0206', NULL, '67 Brannan Street', 'San Francisco', 'California', 'United States', 2, 2),
  (7, 'Uptown Guest', 'guest@uptown-e2e.com', '+1 415 555 0207', NULL, '3100 Fillmore Street', 'San Francisco', 'California', 'United States', 3, 2);

-- Campañas --------------------------------------------------------------------------------
INSERT INTO marketing_campaigns (id, merchant_id, name, channel, content, status, scheduled_at, created_at, updated_at) VALUES
  (1, 2, 'Spring Menu Launch', 'email',
      'Spring is here at Harbor Bistro! Discover our new seasonal menu with fresh asparagus risotto, wild salmon with lemon butter and a strawberry rhubarb tart. Book your table this week and enjoy a complimentary glass of prosecco.',
      'sent', NOW() - INTERVAL '10 days', NOW() - INTERVAL '14 days', NOW() - INTERVAL '10 days'),
  (2, 2, 'Happy Hour SMS Blast', 'sms', 'Happy hour 4-6pm today: 2x1 cocktails and half-price oysters. Show this SMS at the bar.',
      'sent', NOW() - INTERVAL '3 days', NOW() - INTERVAL '5 days', NOW() - INTERVAL '3 days'),
  (3, 2, 'Weekend Brunch Push', 'push', 'Brunch is back this weekend: bottomless mimosas and eggs benedict from 10am.',
      'scheduled', NOW() + INTERVAL '3 days', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (4, 2, 'Loyalty Double Points', 'email', 'Earn double loyalty points on every order next week. Members only.',
      'scheduled', NOW() + INTERVAL '7 days', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'),
  (5, 2, 'Chef Tasting Night', 'inapp', 'Join Chef Rivera for an exclusive seven-course tasting night. Limited seats.',
      'draft', NULL, NOW() - INTERVAL '12 hours', NOW() - INTERVAL '12 hours'),
  (6, 2, 'Exit Survey Popup', 'popup', 'How was your visit today? Tell us in 30 seconds and get 10% off your next order.',
      'draft', NULL, NOW() - INTERVAL '6 hours', NOW() - INTERVAL '6 hours'),
  (7, 2, 'Holiday Closure Notice', 'sms', 'Harbor Bistro Downtown will be closed on December 25th. Happy holidays!',
      'cancelled', NOW() - INTERVAL '20 days', NOW() - INTERVAL '25 days', NOW() - INTERVAL '21 days'),
  (8, 2, 'Old Promo (deleted)', 'email', 'This campaign was deleted and must never be shown.',
      'deleted', NULL, NOW() - INTERVAL '40 days', NOW() - INTERVAL '30 days'),
  (9, 3, 'Uptown Grand Opening', 'email', 'Uptown campaign: must never be shown to Downtown.',
      'sent', NOW() - INTERVAL '4 days', NOW() - INTERVAL '6 days', NOW() - INTERVAL '4 days');

-- Automations -----------------------------------------------------------------------------
INSERT INTO marketing_automations (id, merchant_id, name, trigger, action, action_payload, active, status, created_at, updated_at) VALUES
  (1, 2, 'Welcome New Diners', 'on_new_customer', 'send_email', '{"template_id":1,"subject":"Welcome to Harbor Bistro!"}', true, 'active', NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days'),
  (2, 2, 'Birthday Treat', 'birthday', 'assign_coupon', '{"coupon_code":"BDAY20","discount":20}', true, 'active', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days'),
  (3, 2, 'Win-back Lapsed Guests', 'inactivity', 'send_sms', '{"days_inactive":60}', false, 'active', NOW() - INTERVAL '15 days', NOW() - INTERVAL '2 days'),
  (4, 2, 'Post-Order Thank You', 'on_order_paid', 'send_email', '{"template_id":4,"subject":"Thanks for dining with us"}', true, 'active', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (5, 2, 'Legacy Segment Mover', 'on_order_paid', 'move_segment', NULL, false, 'deleted', NOW() - INTERVAL '60 days', NOW() - INTERVAL '45 days'),
  (6, 3, 'Uptown Welcome', 'on_new_customer', 'send_email', NULL, true, 'active', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days');

-- Pasos de las automations (delay en segundos: 0, 90, 300, 1800, 3600, 86400, 604800, NULL)
INSERT INTO marketing_automation_actions (id, automation_id, sequence, action_type, target_id, payload, delay_seconds, status, created_at) VALUES
  (1, 1, 1, 'send_email', NULL, '{"template_id":1}', 0, 'active', NOW() - INTERVAL '30 days'),
  (2, 1, 2, 'assign_coupon', 1, '{"coupon_code":"WELCOME10"}', 86400, 'active', NOW() - INTERVAL '30 days'),
  (3, 1, 3, 'add_to_segment', 2, NULL, 604800, 'active', NOW() - INTERVAL '30 days'),
  (4, 2, 1, 'assign_coupon', 3, '{"coupon_code":"BDAY20"}', 0, 'active', NOW() - INTERVAL '20 days'),
  (5, 2, 2, 'send_push', NULL, '{"title":"Happy birthday!"}', 3600, 'active', NOW() - INTERVAL '20 days'),
  (6, 3, 1, 'send_sms', NULL, '{"text":"We miss you! 15% off this week."}', 90, 'active', NOW() - INTERVAL '15 days'),
  (7, 3, 2, 'notify_manager', 2, NULL, 1800, 'deleted', NOW() - INTERVAL '15 days'),
  (8, 4, 1, 'send_email', NULL, '{"template_id":4}', 300, 'active', NOW() - INTERVAL '10 days'),
  (9, 4, 2, 'add_loyalty_points', NULL, '{"points":50}', NULL, 'active', NOW() - INTERVAL '10 days'),
  (10, 6, 1, 'webhook', NULL, '{"url":"https://uptown.example/hook"}', 0, 'active', NOW() - INTERVAL '5 days');

-- Audiencia -------------------------------------------------------------------------------
INSERT INTO marketing_campaign_audience (id, marketing_campaign_id, customer_id, status, sent_at, delivered_at, opened_at, clicked_at, error_message, created_at, updated_at) VALUES
  (1, 1, 1, 'clicked', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days' + INTERVAL '1 minute', NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days' + INTERVAL '5 minutes', NULL, NOW() - INTERVAL '10 days', NOW() - INTERVAL '9 days'),
  (2, 1, 2, 'opened', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days' + INTERVAL '2 minutes', NOW() - INTERVAL '8 days', NULL, NULL, NOW() - INTERVAL '10 days', NOW() - INTERVAL '8 days'),
  (3, 1, 3, 'delivered', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days' + INTERVAL '1 minute', NULL, NULL, NULL, NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (4, 1, 4, 'failed', NOW() - INTERVAL '10 days', NULL, NULL, NULL, 'Mailbox unavailable: 550 5.1.1 user unknown (hard bounce)', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (5, 1, 5, 'sent', NOW() - INTERVAL '10 days', NULL, NULL, NULL, NULL, NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days'),
  (6, 2, 1, 'delivered', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '10 seconds', NULL, NULL, NULL, NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (7, 2, 2, 'failed', NOW() - INTERVAL '3 days', NULL, NULL, NULL, 'Carrier rejected the message: invalid phone number', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (8, 2, 6, 'clicked', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '8 seconds', NOW() - INTERVAL '3 days' + INTERVAL '1 hour', NOW() - INTERVAL '3 days' + INTERVAL '2 hours', NULL, NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
  (9, 3, 1, 'pending', NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (10, 3, 2, 'pending', NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
  (11, 9, 7, 'delivered', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days' + INTERVAL '1 minute', NULL, NULL, NULL, NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days');

-- Secuencias -------------------------------------------------------------------------------
SELECT setval(pg_get_serial_sequence('company', 'id'), (SELECT MAX(id) FROM company));
SELECT setval(pg_get_serial_sequence('merchant', 'id'), (SELECT MAX(id) FROM merchant));
SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT MAX(id) FROM users));
SELECT setval(pg_get_serial_sequence('collaborator', 'id'), (SELECT MAX(id) FROM collaborator));
SELECT setval(pg_get_serial_sequence('customer', 'id'), (SELECT MAX(id) FROM customer));
SELECT setval(pg_get_serial_sequence('marketing_campaigns', 'id'), (SELECT MAX(id) FROM marketing_campaigns));
SELECT setval(pg_get_serial_sequence('marketing_automations', 'id'), (SELECT MAX(id) FROM marketing_automations));
SELECT setval(pg_get_serial_sequence('marketing_automation_actions', 'id'), (SELECT MAX(id) FROM marketing_automation_actions));
SELECT setval(pg_get_serial_sequence('marketing_campaign_audience', 'id'), (SELECT MAX(id) FROM marketing_campaign_audience));

COMMIT;
