import { clsx } from 'clsx';
import { Check } from 'lucide-react';

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="mb-8 flex items-center gap-2">
      {steps.map((label, i) => (
        <li key={label} className="flex flex-1 items-center gap-2">
          <span
            className={clsx(
              'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
              i < current && 'bg-success text-white',
              i === current && 'bg-brand-500 text-white',
              i > current && 'bg-gray-200 text-gray-500',
            )}
          >
            {i < current ? <Check className="size-4" /> : i + 1}
          </span>
          <span
            className={clsx('hidden text-sm sm:block', i === current ? 'font-medium text-gray-900' : 'text-gray-500')}
          >
            {label}
          </span>
          {i < steps.length - 1 && <span className="h-px flex-1 bg-gray-200" />}
        </li>
      ))}
    </ol>
  );
}

export const SETUP_STEPS = ['Identity', 'Income', 'Wallets', 'Recipients', 'Rules'];
