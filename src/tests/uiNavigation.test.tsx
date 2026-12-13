import { fireEvent, render, screen } from '@testing-library/react';
import { CheckSquare } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { OnboardingWizard } from '../features/onboarding/OnboardingWizard';
import { EmptyState, PageHeader } from '../components/ui/Primitives';

describe('DailyOS UI Components & Onboarding Flow', () => {
  it('renders OnboardingWizard Step 1 and validates Display Name on Step 2', () => {
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);

    expect(
      screen.getByText('Organize your day. Manage your money. Achieve your goals.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Fresh/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Explore Demo/i })).toBeInTheDocument();

    // Advance to Step 2
    fireEvent.click(screen.getByRole('button', { name: /Start Fresh/i }));
    expect(screen.getByText('Personal Profile')).toBeInTheDocument();

    // Try continuing without display name -> validation error shown
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByText(/Please enter your display name/i)).toBeInTheDocument();

    // Fill display name -> advances cleanly to Step 3 (Financial Setup)
    fireEvent.change(screen.getByLabelText(/Display Name/i), {
      target: { value: 'Juan Dela Cruz' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByText('Financial Setup')).toBeInTheDocument();
  });

  it('renders PageHeader and EmptyState cleanly with action button', () => {
    const onAction = vi.fn();
    render(
      <div>
        <PageHeader title="Tasks" description="Plan and track daily deliverables" />
        <EmptyState
          icon={<CheckSquare className="w-6 h-6" />}
          title="No tasks yet"
          description="Create your first task to start tracking progress."
          action={<button onClick={onAction}>New Task</button>}
        />
      </div>
    );

    expect(screen.getByText('Tasks')).toBeInTheDocument();
    expect(screen.getByText('No tasks yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New Task' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
