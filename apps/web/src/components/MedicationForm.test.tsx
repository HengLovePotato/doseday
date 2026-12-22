import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { MedicationForm } from './MedicationForm';

describe('MedicationForm', () => {
  it('requires a name', async () => {
    const onSubmit = vi.fn();
    render(<MedicationForm submitLabel="Save" onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Give the medication a name.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('follows the form with a sensible unit and submits with a first schedule', async () => {
    const onSubmit = vi.fn();
    render(<MedicationForm withSchedule submitLabel="Save" onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText('Name'), 'Amoxicillin');
    await userEvent.selectOptions(screen.getByLabelText('Form'), 'LIQUID');
    expect(screen.getByLabelText('Counted in')).toHaveValue('ml');
    await userEvent.type(screen.getByLabelText('Stock on hand (ml)'), '100');
    await userEvent.click(screen.getByRole('button', { name: 'Colour #7c3aed' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Amoxicillin',
        form: 'LIQUID',
        unit: 'ml',
        stockQuantity: 100,
        colour: '#7c3aed',
        schedule: expect.objectContaining({ kind: 'DAILY', times: ['08:00'] }),
      }),
    );
  });

  it('shows server-side field errors', () => {
    const error = new ApiError(409, 'DUPLICATE', 'That already exists.');
    render(<MedicationForm submitLabel="Save" onSubmit={() => {}} error={error} />);
    expect(screen.getByRole('alert')).toHaveTextContent('That already exists.');
  });
});
