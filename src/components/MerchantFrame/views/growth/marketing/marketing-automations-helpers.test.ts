import { describe, expect, it } from 'vitest';
import {
  actionLabel,
  automationsConfigFilename,
  buildAutomationsConfigCsv,
  csvCell,
  formatActionPayload,
  formatEnumLabel,
  isRunning,
  parseActionPayloadInput,
  samePayload,
  simulateTrigger,
  statusBadge,
  triggerLabel,
} from './marketing-automations-helpers';
import {
  backendAutomation,
  birthdayCoupon,
  thankYouSms,
  toAutomation,
  welcomeEmail,
} from './marketing-automations-test-utils';

describe('marketing-automations-helpers — tags de enum y status (Historia 10)', () => {
  it('formatea los valores de enum como etiquetas legibles', () => {
    expect(formatEnumLabel('on_order_paid')).toBe('On Order Paid');
    expect(triggerLabel('on_order_paid')).toBe('On Order Paid');
    expect(triggerLabel('on_new_customer')).toBe('On New Customer');
    expect(triggerLabel('inactivity')).toBe('Inactivity');
    expect(triggerLabel('birthday')).toBe('Birthday');
    expect(actionLabel('send_email')).toBe('Send Email');
    expect(actionLabel('send_sms')).toBe('Send SMS');
    expect(actionLabel('assign_coupon')).toBe('Assign Coupon');
    expect(actionLabel('move_segment')).toBe('Move Segment');
    // Valores que el front aún no conoce: formato genérico.
    expect(triggerLabel('cart_abandoned')).toBe('Cart Abandoned');
  });

  it('badge de status con color: ACTIVE verde, DELETED rojo', () => {
    expect(statusBadge('active')).toEqual({ label: 'ACTIVE', className: 'bg-emerald-100 text-emerald-800' });
    expect(statusBadge('deleted')).toEqual({ label: 'DELETED', className: 'bg-red-100 text-red-800' });
  });

  it('action_payload con sangría; texto no-JSON tal cual; vacío sin payload', () => {
    expect(formatActionPayload('{"template_id":1,"subject":"Hi"}')).toBe(
      '{\n  "template_id": 1,\n  "subject": "Hi"\n}',
    );
    expect(formatActionPayload('not json')).toBe('not json');
    expect(formatActionPayload(null)).toBe('');
    expect(formatActionPayload('   ')).toBe('');
  });

  it('valida el payload del editor: vacío → null, JSON → compacto, inválido → error', () => {
    expect(parseActionPayloadInput('  ')).toEqual({ value: null });
    expect(parseActionPayloadInput('{\n  "coupon_id": 5\n}')).toEqual({ value: '{"coupon_id":5}' });
    expect(parseActionPayloadInput('{coupon_id: 5}')).toHaveProperty('error');
  });

  it('compara payloads por contenido JSON', () => {
    expect(samePayload('{"a":1}', '{\n  "a": 1\n}')).toBe(true);
    expect(samePayload(null, '')).toBe(true);
    expect(samePayload('{"a":1}', '{"a":2}')).toBe(false);
  });
});

describe('marketing-automations-helpers — Quick Launch (Historia 9)', () => {
  const automations = [welcomeEmail, birthdayCoupon, thankYouSms, backendAutomation({ id: '8', trigger: 'on_order_paid', status: 'deleted' })].map(
    toAutomation,
  );

  it('isRunning: active = true y sin baja lógica', () => {
    expect(automations.filter(isRunning).map((a) => a.id)).toEqual([1, 3]);
  });

  it('simulateTrigger lista las que se dispararían y las pausadas, sin las borradas', () => {
    const paid = simulateTrigger(automations, 'on_order_paid');
    expect(paid.firing.map((a) => a.id)).toEqual([3]);
    expect(paid.paused).toEqual([]);
    const birthday = simulateTrigger(automations, 'birthday');
    expect(birthday.firing).toEqual([]);
    expect(birthday.paused.map((a) => a.id)).toEqual([2]);
    expect(simulateTrigger(automations, 'inactivity')).toEqual({ trigger: 'inactivity', firing: [], paused: [] });
  });

  it('csvCell escapa comas, comillas y saltos de línea y neutraliza fórmulas', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell(null)).toBe('');
    expect(csvCell(false)).toBe('false');
    expect(csvCell(12)).toBe('12');
  });

  it('buildAutomationsConfigCsv: cabecera con los campos enlazados y una fila por automatización', () => {
    const csv = buildAutomationsConfigCsv([toAutomation(birthdayCoupon)]);
    expect(csv).toBe(
      'id,merchant_id,name,trigger,action,action_payload,active,status,created_at,updated_at\r\n' +
        '2,7,Birthday Coupon,birthday,assign_coupon,"{""coupon_id"":5}",false,active,2026-10-15T09:00:00.000Z,2026-10-15T09:00:00.000Z',
    );
  });

  it('nombre del fichero con la fecha local', () => {
    expect(automationsConfigFilename(new Date(2026, 11, 6, 23, 59))).toBe('marketing-automations-config-2026-12-06.csv');
  });
});
