import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingAutomationFormDrawer } from './MarketingAutomationFormDrawer';
import { toAutomation, welcomeEmail } from './marketing-automations-test-utils';

const automation = toAutomation(welcomeEmail);

afterEach(cleanup);

function renderEditor(onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn()) {
  render(<MarketingAutomationFormDrawer automation={automation} onSubmit={onSubmit} onClose={onClose} />);
  return { onSubmit, onClose };
}

describe('MarketingAutomationFormDrawer — Historia 10: editor de la automatización', () => {
  it('precarga los campos (payload con sangría) y envía solo los que cambian', async () => {
    const { onSubmit } = renderEditor();
    expect(screen.getByRole('dialog', { name: 'Edit Welcome Email' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name *')).toHaveValue('Welcome Email');
    expect(screen.getByLabelText('Trigger *')).toHaveValue('on_new_customer');
    expect(screen.getByLabelText('Action *')).toHaveValue('send_email');
    expect(screen.getByLabelText('Action payload (JSON)')).toHaveValue(
      '{\n  "template_id": 1,\n  "subject": "Welcome!"\n}',
    );

    await userEvent.clear(screen.getByLabelText('Name *'));
    await userEvent.type(screen.getByLabelText('Name *'), '  Welcome Series ');
    await userEvent.selectOptions(screen.getByLabelText('Trigger *'), 'on_order_paid');
    await userEvent.click(screen.getByRole('switch', { name: 'Active' }));
    fireEvent.change(screen.getByLabelText('Action payload (JSON)'), {
      target: { value: '{ "template_id": 2 }' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Welcome Series',
      trigger: 'on_order_paid',
      active: false,
      actionPayload: '{"template_id":2}',
    });
  });

  it('vaciar el payload lo borra (actionPayload: null)', async () => {
    const { onSubmit } = renderEditor();
    await userEvent.clear(screen.getByLabelText('Action payload (JSON)'));
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onSubmit).toHaveBeenCalledWith({ actionPayload: null });
  });

  it('valida nombre obligatorio y JSON del payload antes de enviar', async () => {
    const { onSubmit } = renderEditor();
    await userEvent.clear(screen.getByLabelText('Name *'));
    fireEvent.change(screen.getByLabelText('Action payload (JSON)'), { target: { value: '{template_id: 1}' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(screen.getByText('Name is required.')).toBeInTheDocument();
    expect(screen.getByText(/Action payload must be valid JSON/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sin cambios (el payload solo reformateado) cierra sin PUT', async () => {
    const { onSubmit, onClose } = renderEditor();
    fireEvent.change(screen.getByLabelText('Action payload (JSON)'), {
      target: { value: '{"template_id":1,"subject":"Welcome!"}' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('muestra el error del back-end sin cerrar el panel', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Action payload must be a valid JSON string'));
    const { onClose } = renderEditor(onSubmit);
    await userEvent.selectOptions(screen.getByLabelText('Action *'), 'send_sms');
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Action payload must be a valid JSON string');
    expect(onClose).not.toHaveBeenCalled();
  });
});

function renderCreate(onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn()) {
  render(<MarketingAutomationFormDrawer mode="create" onSubmit={onSubmit} onClose={onClose} />);
  return { onSubmit, onClose };
}

describe('MarketingAutomationFormDrawer — alta (+ CREATE AUTOMATION)', () => {
  it('arranca vacío, activo y sin datos de un registro existente', () => {
    renderCreate();
    expect(screen.getByRole('dialog', { name: 'New Automation' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name *')).toHaveValue('');
    expect(screen.getByLabelText('Trigger *')).toHaveValue('');
    expect(screen.getByLabelText('Action *')).toHaveValue('');
    expect(screen.getByLabelText('Action payload (JSON)')).toHaveValue('');
    expect(screen.getByRole('switch', { name: 'Active' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText(/Merchant #/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Automation' })).toBeInTheDocument();
  });

  it('exige nombre, trigger y acción, y un payload JSON válido', async () => {
    const { onSubmit } = renderCreate();
    fireEvent.change(screen.getByLabelText('Action payload (JSON)'), { target: { value: '{coupon_id: 5}' } });
    await userEvent.click(screen.getByRole('button', { name: 'Create Automation' }));

    expect(screen.getByText('Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Trigger is required.')).toBeInTheDocument();
    expect(screen.getByText('Action is required.')).toBeInTheDocument();
    expect(screen.getByText(/Action payload must be valid JSON/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('envía el cuerpo de POST con el payload compacto y el interruptor active', async () => {
    const { onSubmit } = renderCreate();
    await userEvent.type(screen.getByLabelText('Name *'), '  Birthday Coupon ');
    await userEvent.selectOptions(screen.getByLabelText('Trigger *'), 'birthday');
    await userEvent.selectOptions(screen.getByLabelText('Action *'), 'assign_coupon');
    await userEvent.click(screen.getByRole('switch', { name: 'Active' }));
    fireEvent.change(screen.getByLabelText('Action payload (JSON)'), { target: { value: '{ "coupon_id": 5 }' } });
    await userEvent.click(screen.getByRole('button', { name: 'Create Automation' }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Birthday Coupon',
      trigger: 'birthday',
      action: 'assign_coupon',
      active: false,
      actionPayload: '{"coupon_id":5}',
    });
  });

  it('sin payload no envía actionPayload', async () => {
    const { onSubmit } = renderCreate();
    await userEvent.type(screen.getByLabelText('Name *'), 'Thank-you SMS');
    await userEvent.selectOptions(screen.getByLabelText('Trigger *'), 'on_order_paid');
    await userEvent.selectOptions(screen.getByLabelText('Action *'), 'send_sms');
    await userEvent.click(screen.getByRole('button', { name: 'Create Automation' }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Thank-you SMS',
      trigger: 'on_order_paid',
      action: 'send_sms',
      active: true,
    });
  });

  it('muestra el error del back-end sin cerrar el panel', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Merchant not found'));
    const { onClose } = renderCreate(onSubmit);
    await userEvent.type(screen.getByLabelText('Name *'), 'Win-back');
    await userEvent.selectOptions(screen.getByLabelText('Trigger *'), 'inactivity');
    await userEvent.selectOptions(screen.getByLabelText('Action *'), 'send_email');
    await userEvent.click(screen.getByRole('button', { name: 'Create Automation' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Merchant not found');
    expect(onClose).not.toHaveBeenCalled();
  });
});
