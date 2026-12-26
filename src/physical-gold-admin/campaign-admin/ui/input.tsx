import * as React from 'react';
import { cn } from './cn';

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = 'text', ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      'flex h-9 w-full rounded-lg border border-[#d8d0e8] bg-white px-3 py-1.5 text-sm text-[#231b37] shadow-2xs transition-colors placeholder:text-[#635a73]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8656d9]/20 focus-visible:border-[#6339b4] disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-9 w-full rounded-lg border border-[#d8d0e8] bg-white px-3 py-1.5 text-sm text-[#231b37] shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8656d9]/20 focus-visible:border-[#6339b4] disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[88px] w-full rounded-lg border border-[#d8d0e8] bg-white px-3 py-2 text-sm text-[#231b37] shadow-2xs transition-colors placeholder:text-[#635a73]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8656d9]/20 focus-visible:border-[#6339b4] disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export { Input, Select, Textarea };
